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

        std::cout << "Native audio: stereo, selection loop, seek, resampling, mono and finite-output checks passed.\n";
        return EXIT_SUCCESS;
    }
    catch (const std::exception& error)
    {
        std::cerr << error.what() << '\n';
        return EXIT_FAILURE;
    }
}
