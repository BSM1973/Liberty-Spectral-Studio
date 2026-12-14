#pragma once

#include "PluginProcessor.h"
#include "StandaloneWindowPresentation.h"

class LibertySpectralEditor final : public juce::AudioProcessorEditor, private juce::Timer
{
public:
    explicit LibertySpectralEditor(LibertySpectralProcessor&);
    ~LibertySpectralEditor() override;
    void paint(juce::Graphics&) override;
    void resized() override;

private:
    class LocalBrowser final : public juce::WebBrowserComponent
    {
    public:
        explicit LocalBrowser(const Options& options) : WebBrowserComponent(options) {}
        bool pageAboutToLoad(const juce::String& url) override;
        void newWindowAttemptingToLoad(const juce::String&) override {}
    };
    juce::WebBrowserComponent::Options makeBrowserOptions();
    static std::optional<juce::WebBrowserComponent::Resource> resourceFor(const juce::String&);
    void handleCommand(const juce::var&);
    void respond(const juce::var& id, const juce::var& result, const juce::String& error = {});
    juce::var withWindowState(juce::var);
    juce::Result setFullscreen(bool);
    void openAudio(const juce::var& id);
    void openProject(const juce::var& id);
    void saveProject(const juce::var& id, const juce::var& arguments);
    void exportAudio(const juce::var& id, const juce::var& arguments);
    void timerCallback() override;

    LibertySpectralProcessor& processor;
    LocalBrowser browser;
    juce::Label browserError;
    std::unique_ptr<juce::FileChooser> fileChooser;
    int collectionTick = 0;
    // Destroy before the browser: restoring a fullscreen window resizes its editor.
    liberty::StandaloneWindowPresentation windowPresentation;

    JUCE_DECLARE_NON_COPYABLE_WITH_LEAK_DETECTOR(LibertySpectralEditor)
};
