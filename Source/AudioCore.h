#pragma once

#include <algorithm>
#include <atomic>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <vector>

namespace liberty
{
// Published immutable clips are reclaimed by the message thread, never the audio callback.
struct AudioClip
{
    double sampleRate = 48000.0;
    std::vector<std::vector<float>> channels;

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
                int count, double hostRate, float targetGain) noexcept
    {
        const auto serial = seekSerial.load(std::memory_order_acquire);
        if (serial != consumedSeekSerial)
        {
            cursorSeconds = requestedPosition.load(std::memory_order_relaxed);
            cursorOriginSeconds = cursorSeconds;
            elapsedOutputFrames = 0;
            consumedSeekSerial = serial;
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
        for (int i = 0; i < count; ++i)
        {
            currentGain += gainStep;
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
            const auto frame = cursorSeconds * clip->sampleRate;
            const auto left = std::min(static_cast<std::size_t>(frame), clip->frames() - 1);
            const auto right = std::min(left + 1, clip->frames() - 1);
            const auto fraction = static_cast<float>(frame - static_cast<double>(left));
            for (int channel = 0; channel < outputChannels; ++channel)
            {
                const auto sourceChannel = std::min(static_cast<std::size_t>(channel), clip->channels.size() - 1);
                const auto& source = clip->channels[sourceChannel];
                const auto sample = source[left] + fraction * (source[right] - source[left]);
                output[channel][i] = std::isfinite(sample) ? sample * currentGain : 0.0f;
            }
            ++elapsedOutputFrames;
            cursorSeconds = cursorOriginSeconds + static_cast<double>(elapsedOutputFrames) / hostRate;
        }
        publishedPosition.store(cursorSeconds, std::memory_order_release);
    }

private:
    std::atomic<bool> playing { false }, loop { false };
    std::atomic<double> regionStart { 0.0 }, regionEnd { 0.0 }, requestedPosition { 0.0 }, publishedPosition { 0.0 };
    std::atomic<std::uint64_t> seekSerial { 0 };
    std::uint64_t consumedSeekSerial = 0;
    double cursorSeconds = 0.0;
    double cursorOriginSeconds = 0.0, previousHostRate = 0.0;
    std::uint64_t elapsedOutputFrames = 0;
    float currentGain = 1.0f;
};
} // namespace liberty
