#include "AudioCore.h"
#include <cstdlib>
#include <iostream>
#include <limits>
#include <stdexcept>

static void check(bool condition, const char* message)
{
    if (!condition) throw std::runtime_error(message);
}
static bool near(double a, double b, double tolerance = 1.0e-5) { return std::abs(a - b) <= tolerance; }

int main()
{
    try
    {
        liberty::AudioClip clip;
        clip.sampleRate = 4.0;
        clip.channels = {{0.0f, 0.25f, 0.5f, 0.75f}, {0.0f, -0.25f, -0.5f, -0.75f}};
        liberty::PreviewTransport transport;
        float left[12] {}, right[12] {};
        float* output[] {left, right};
        transport.play(0.0, 1.0, false);
        transport.render(&clip, output, 2, 4, 4.0, 1.0f);
        check(near(left[2], 0.5) && near(right[2], -0.5), "native stereo routing");
        check(near(transport.position(), 1.0), "native position update");
        transport.render(&clip, output, 2, 1, 4.0, 1.0f);
        check(!transport.isPlaying(), "native playback must stop at region end");

        transport.play(0.25, 0.75, true);
        transport.render(&clip, output, 2, 6, 4.0, 1.0f);
        for (int i = 0; i < 6; ++i)
            check(near(left[i], i % 2 == 0 ? 0.25 : 0.5), "native selected-region loop");

        transport.play(0.0, 1.0, false);
        transport.render(&clip, output, 2, 4, 8.0, 1.0f);
        check(near(left[1], 0.125) && near(left[3], 0.375), "native sample-rate conversion");
        transport.seek(0.5);
        transport.render(&clip, output, 2, 1, 4.0, 1.0f);
        check(near(left[0], 0.5), "native seek is applied at next audio block");
        transport.stop();
        check(!transport.isPlaying(), "native stop");

        clip.channels = {{0.1f, 0.2f, std::numeric_limits<float>::quiet_NaN(), 0.4f}};
        transport.play(0.0, 1.0, false);
        transport.render(&clip, output, 2, 4, 4.0, 1.0f);
        check(near(left[0], right[0]), "mono clips must feed both stereo outputs");
        for (const auto sample : left) check(std::isfinite(sample), "non-finite samples must not reach host");

        liberty::AudioClip longClip;
        longClip.sampleRate = 44100.0;
        longClip.channels.resize(1);
        longClip.channels.front().resize(44100 * 14);
        for (std::size_t i = 0; i < longClip.frames(); ++i)
            longClip.channels[0][i] = static_cast<float>(i % 1024) / 1024.0f;
        std::vector<float> looped(52921, 0.0f);
        float* loopOutput[] {looped.data()};
        transport.play(12.26, 12.86, true);
        transport.render(&longClip, loopOutput, 1, static_cast<int>(looped.size()), 44100.0, 1.0f);
        check(near(looped[0], looped[26460]) && near(looped[0], looped[52920]),
              "600 ms selection loops must retain exact frame boundaries at 44.1 kHz");

        // Different rates/channel layouts prove that bypass reads the original
        // at the same time position, rather than replaying or muting the clip.
        liberty::AudioClip pairedClip;
        pairedClip.sampleRate = 48000.0;
        pairedClip.channels.resize(2, std::vector<float>(48000));
        for (std::size_t i = 0; i < pairedClip.frames(); ++i)
        {
            pairedClip.channels[0][i] = 0.25f * static_cast<float>(i / pairedClip.sampleRate);
            pairedClip.channels[1][i] = -pairedClip.channels[0][i];
        }
        pairedClip.reference = std::make_unique<liberty::AudioClip>();
        pairedClip.reference->sampleRate = 24000.0;
        pairedClip.reference->channels.resize(1, std::vector<float>(24000));
        for (std::size_t i = 0; i < pairedClip.reference->frames(); ++i)
            pairedClip.reference->channels[0][i] = static_cast<float>(i / pairedClip.reference->sampleRate);
        liberty::PreviewTransport bypassTransport;
        std::vector<float> bypassLeft(480), bypassRight(480);
        float* bypassOutput[] {bypassLeft.data(), bypassRight.data()};
        bypassTransport.play(0.1, 0.2, true);
        bypassTransport.render(&pairedClip, bypassOutput, 2, 480, 48000.0, 0.5f, false);
        check(near(bypassLeft.back(), (0.1 + 479.0 / 48000.0) * 0.25 * 0.5), "processed preview and output gain");
        check(near(bypassRight.back(), -bypassLeft.back()), "processed stereo channels are preserved");
        check(near(bypassTransport.position(), 0.11, 1.0e-9), "processed playback advances normally");

        bypassTransport.render(&pairedClip, bypassOutput, 2, 480, 48000.0, 0.5f, true);
        check(bypassLeft.front() > 0.11 * 0.25 * 0.5 && bypassLeft.front() < 0.11 * 0.5,
              "bypass transition crossfades rather than producing a discontinuity");
        check(near(bypassLeft.back(), (0.11 + 479.0 / 48000.0) * 0.5),
              "bypass must read the actual original with its own sample rate and retain output gain");
        check(near(bypassRight.back(), bypassLeft.back()), "mono reference feeds both preview outputs");
        check(bypassTransport.isPlaying() && near(bypassTransport.position(), 0.12, 1.0e-9),
              "activating bypass must not stop, restart or seek the transport");

        bypassTransport.render(&pairedClip, bypassOutput, 2, 480, 48000.0, 0.5f, false);
        check(near(bypassLeft.back(), (0.12 + 479.0 / 48000.0) * 0.25 * 0.5)
              && near(bypassRight.back(), -bypassLeft.back()), "disabling bypass returns to processed audio");
        check(near(bypassTransport.position(), 0.13, 1.0e-9), "disabling bypass keeps playback position continuous");

        bypassTransport.seek(0.199);
        bypassTransport.render(&pairedClip, bypassOutput, 2, 480, 48000.0, 0.5f, true);
        check(near(bypassLeft.front(), 0.199 * 0.5) && near(bypassLeft[48], 0.1 * 0.5),
              "bypassed preview must preserve exact selection loop boundaries");
        check(near(bypassTransport.position(), 0.109, 1.0e-9), "loop position survives bypass");

        pairedClip.reference->channels[0].resize(2400); // 100 ms original, 1 s processed timeline.
        bypassTransport.play(0.2, 0.3, false);
        bypassTransport.render(&pairedClip, bypassOutput, 2, 480, 48000.0, 0.5f, true);
        check(near(bypassLeft.front(), 0.0) && near(bypassLeft.back(), 0.0)
              && bypassTransport.isPlaying() && near(bypassTransport.position(), 0.21, 1.0e-9),
              "short reference is silent after its end without shortening the processed timeline");

        pairedClip.reference.reset();
        bypassTransport.play(0.1, 0.2, false);
        bypassTransport.render(&pairedClip, bypassOutput, 2, 480, 48000.0, 0.5f, true);
        check(near(bypassLeft.back(), (0.1 + 479.0 / 48000.0) * 0.25 * 0.5),
              "legacy clips without a reference remain audible when bypass is enabled");

        std::cout << "Native audio: stereo, selection loop, seek, resampling, mono, finite output and continuous original/processed bypass passed.\n";
        return EXIT_SUCCESS;
    }
    catch (const std::exception& error)
    {
        std::cerr << error.what() << '\n';
        return EXIT_FAILURE;
    }
}
