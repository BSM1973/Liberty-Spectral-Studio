#pragma once

#include <JuceHeader.h>
#include "AudioCore.h"
#include <array>
#include <memory>
#include <vector>

class LibertySpectralProcessor final : public juce::AudioProcessor, private juce::AsyncUpdater
{
public:
    LibertySpectralProcessor();
    ~LibertySpectralProcessor() override;

    void prepareToPlay(double sampleRate, int maximumBlockSize) override;
    void releaseResources() override;
    void processBlock(juce::AudioBuffer<float>&, juce::MidiBuffer&) override;
    bool isBusesLayoutSupported(const BusesLayout&) const override;
    juce::AudioProcessorEditor* createEditor() override;
    bool hasEditor() const override { return true; }
    const juce::String getName() const override { return JucePlugin_Name; }
    bool acceptsMidi() const override { return false; }
    bool producesMidi() const override { return false; }
    bool isMidiEffect() const override { return false; }
    double getTailLengthSeconds() const override { return 0.0; }
    int getNumPrograms() override { return 1; }
    int getCurrentProgram() override { return 0; }
    void setCurrentProgram(int) override {}
    const juce::String getProgramName(int) override { return {}; }
    void changeProgramName(int, const juce::String&) override {}
    void getStateInformation(juce::MemoryBlock&) override;
    void setStateInformation(const void*, int) override;

    juce::var getNativeState() const;
    juce::var getTransportState() const;
    void saveInterfaceState(const juce::var& state);
    juce::Result loadAudio(const juce::String& wavBase64, const juce::String& name,
                          const juce::String& referenceWavBase64 = {});
    juce::Result restoreAudio(juce::var& payload);
    juce::Result openFile(const juce::File&, juce::var& payload);
    juce::Result startCapture();
    juce::Result stopCapture(juce::var& payload);
    juce::Result play(double start, double end, bool loop);
    void stop() { transport.stop(); }
    void seek(double seconds) { transport.seek(seconds); }
    void setOutput(float gainDb, bool bypass);
    void collectRetiredBuffers();

    static juce::Result decodeBase64(const juce::String&, juce::MemoryBlock&);
    static juce::File stemEngineDirectory();
    static bool isStemEngineReady();

private:
    struct CaptureSession
    {
        explicit CaptureSession(double rate);
        double sampleRate;
        juce::AudioBuffer<float> data;
        std::atomic<int> publishedFrames { 0 };
        int cursor = 0; // Owned only by the audio thread.
        std::atomic<bool> full { false };
    };

    static juce::AudioProcessorValueTreeState::ParameterLayout createParameters();
    static juce::Result readClip(juce::AudioFormatReader&, std::unique_ptr<liberty::AudioClip>&);
    static juce::Result encodeClip(const liberty::AudioClip&, const juce::String& name, juce::var&);
    void publishClip(std::unique_ptr<liberty::AudioClip>, const juce::String& name);
    juce::Result installAudioBytes(juce::MemoryBlock, const juce::String& name,
                                  juce::MemoryBlock referenceBytes = {});
    void handleAsyncUpdate() override;
    const liberty::AudioClip* acquireClip() noexcept;
    CaptureSession* acquireCapture() noexcept;

    juce::AudioProcessorValueTreeState parameters;
    std::atomic<float>* gainParameter = nullptr;
    std::atomic<float>* bypassParameter = nullptr;
    juce::AudioFormatManager formats;
    std::atomic<double> hostSampleRate { 48000.0 };
    std::atomic<bool> audioPrepared { false };
    liberty::PreviewTransport transport;
    juce::SmoothedValue<float> passThroughGain;
    std::array<std::atomic<float>, 2> outputPeak {};

    std::unique_ptr<liberty::AudioClip> clipOwner;
    std::vector<std::unique_ptr<liberty::AudioClip>> retiredClips;
    std::atomic<const liberty::AudioClip*> activeClip { nullptr }, clipInUse { nullptr };
    std::unique_ptr<CaptureSession> captureOwner;
    std::vector<std::unique_ptr<CaptureSession>> retiredCaptures;
    std::atomic<CaptureSession*> activeCapture { nullptr }, captureInUse { nullptr };
    juce::String sourceName;

    mutable juce::CriticalSection interfaceStateLock;
    juce::String interfaceStateJson { "{}" };
    std::shared_ptr<const juce::MemoryBlock> storedAudio, storedReferenceAudio;
    std::shared_ptr<const juce::MemoryBlock> pendingAudioRestore, pendingReferenceRestore;
    juce::String restoreError;
    bool pendingStateRestore = false;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(LibertySpectralProcessor)
};
