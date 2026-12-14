#pragma once

#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <memory>
#include <vector>

namespace liberty
{
// Published immutable clips are reclaimed by the message thread, never the audio callback.
struct AudioClip
{
    double sampleRate = 48000.0;
    std::vector<std::vector<float>> channels;
    // Both sources are published together. The parent clip's lifetime protects
    // this optional dry source while the audio thread is reading either one.
    std::unique_ptr<AudioClip> reference;

    std::size_t frames() const noexcept { return channels.empty() ? 0 : channels.front().size(); }
    double duration() const noexcept { return sampleRate > 0.0 ? static_cast<double>(frames()) / sampleRate : 0.0; }
};

class PreviewTransport
{
public:
    void play(double start, double end, bool shouldLoop) noexcept
    {
        regionStart.store(std::max(0.0, start));
        regionEnd.store(std::max(start, end));
        loop.store(shouldLoop);
        seek(start);
        playing.store(true, std::memory_order_release);
    }

    void stop() noexcept { playing.store(false, std::memory_order_release); }
    void seek(double seconds) noexcept
    {
        requestedPosition.store(std::max(0.0, seconds), std::memory_order_relaxed);
        seekSerial.fetch_add(1, std::memory_order_release);
    }

    bool isPlaying() const noexcept { return playing.load(std::memory_order_acquire); }
    double position() const noexcept { return publishedPosition.load(std::memory_order_acquire); }

    // The caller clears the output and selects pass-through before calling render.
    // This function performs no allocation, lock acquisition, I/O or reference destruction.
    void render(const AudioClip* clip, float* const* output, int outputChannels,
                int count, double hostRate, float targetGain, bool bypass = false) noexcept
    {
        const auto* dry = clip != nullptr ? clip->reference.get() : nullptr;
        const auto targetDryMix = bypass && dry != nullptr && dry->frames() > 0 ? 1.0f : 0.0f;
        const auto serial = seekSerial.load(std::memory_order_acquire);
        if (serial != consumedSeekSerial)
        {
            cursorSeconds = requestedPosition.load(std::memory_order_relaxed);
            cursorOriginSeconds = cursorSeconds;
            elapsedOutputFrames = 0;
            consumedSeekSerial = serial;
            // A new playback or explicit seek starts on the selected source.
            // Toggling bypass during playback leaves this serial unchanged.
            dryMix = targetDryMix;
        }
        if (!isPlaying() || clip == nullptr || clip->frames() == 0 || outputChannels < 1
            || count < 1 || !(hostRate > 0.0))
        {
            publishedPosition.store(cursorSeconds, std::memory_order_release);
            return;
        }
        const auto clipLength = clip->duration();
        const auto start = std::clamp(regionStart.load(), 0.0, clipLength);
        const auto requestedEnd = regionEnd.load();
        const auto end = requestedEnd > start ? std::min(requestedEnd, clipLength) : clipLength;
        const auto looping = loop.load();
        if (hostRate != previousHostRate)
        {
            cursorOriginSeconds = cursorSeconds;
            elapsedOutputFrames = 0;
            previousHostRate = hostRate;
        }
        const auto gainStep = (targetGain - currentGain) / static_cast<float>(count);
        const auto dryMixStep = static_cast<float>(1.0 / std::max(1.0, hostRate * 0.005));
        for (int i = 0; i < count; ++i)
        {
            currentGain += gainStep;
            dryMix += std::clamp(targetDryMix - dryMix, -dryMixStep, dryMixStep);
            if (cursorSeconds >= end - 1.0e-9 || cursorSeconds < start - 1.0e-9)
            {
                if (looping && end > start)
                {
                    cursorSeconds = start + std::fmod(std::max(0.0, cursorSeconds - start), end - start);
                    // Snap near-exact boundaries. Accumulating seconds per sample
                    // otherwise adds or drops a frame in long selections.
                    if (std::abs(cursorSeconds - end) < 1.0e-9) cursorSeconds = start;
                    cursorOriginSeconds = cursorSeconds;
                    elapsedOutputFrames = 0;
                }
                else
                {
                    if (seekSerial.load(std::memory_order_acquire) == serial)
                        playing.store(false, std::memory_order_release);
                    cursorSeconds = end;
                    break;
                }
            }
            for (int channel = 0; channel < outputChannels; ++channel)
            {
                const auto wetSample = sampleAt(*clip, cursorSeconds, channel);
                const auto drySample = dry != nullptr ? sampleAt(*dry, cursorSeconds, channel) : wetSample;
                output[channel][i] = (wetSample + dryMix * (drySample - wetSample)) * currentGain;
            }
            ++elapsedOutputFrames;
            cursorSeconds = cursorOriginSeconds + static_cast<double>(elapsedOutputFrames) / hostRate;
        }
        publishedPosition.store(cursorSeconds, std::memory_order_release);
    }

private:
    static float sampleAt(const AudioClip& clip, double seconds, int channel) noexcept
    {
        if (!(clip.sampleRate > 0.0) || clip.channels.empty() || !(seconds >= 0.0)) return 0.0f;
        const auto& source = clip.channels[std::min(static_cast<std::size_t>(channel), clip.channels.size() - 1)];
        const auto frame = seconds * clip.sampleRate;
        // A shorter reference contributes silence after its end. It must not
        // truncate the processed timeline or hold its final sample indefinitely.
        if (source.empty() || frame >= static_cast<double>(source.size())) return 0.0f;
        const auto left = static_cast<std::size_t>(frame);
        const auto right = std::min(left + 1, source.size() - 1);
        const auto fraction = static_cast<float>(frame - static_cast<double>(left));
        const auto sample = source[left] + fraction * (source[right] - source[left]);
        return std::isfinite(sample) ? sample : 0.0f;
    }

    std::atomic<bool> playing { false }, loop { false };
    std::atomic<double> regionStart { 0.0 }, regionEnd { 0.0 }, requestedPosition { 0.0 }, publishedPosition { 0.0 };
    std::atomic<std::uint64_t> seekSerial { 0 };
    std::uint64_t consumedSeekSerial = 0;
    double cursorSeconds = 0.0;
    double cursorOriginSeconds = 0.0, previousHostRate = 0.0;
    std::uint64_t elapsedOutputFrames = 0;
    float currentGain = 1.0f, dryMix = 0.0f;
};
} // namespace liberty
