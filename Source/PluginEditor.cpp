#include "PluginEditor.h"
#include "WebResources.h"
#include <cstring>

namespace
{
juce::var makeObject(std::initializer_list<std::pair<juce::Identifier, juce::var>> values)
{
    auto* object = new juce::DynamicObject();
    for (const auto& value : values) object->setProperty(value.first, value.second);
    return juce::var(object);
}
}

LibertySpectralEditor::LibertySpectralEditor(LibertySpectralProcessor& owner)
    : AudioProcessorEditor(owner), processor(owner), browser(makeBrowserOptions()),
      windowPresentation(*this, owner.wrapperType == juce::AudioProcessor::wrapperType_Standalone)
{
    setResizable(true, true);
    if (windowPresentation.isStandalone())
        setResizeLimits(1100, 720, 32768, 32768);
    else
        setResizeLimits(1100, 720, 3840, 2160);
    auto initialSize = juce::Point<int>(1500, 920);
    if (windowPresentation.isStandalone())
        if (const auto* display = juce::Desktop::getInstance().getDisplays().getPrimaryDisplay())
            initialSize = { juce::jlimit(1100, 1500, display->userArea.getWidth() - 40),
                            juce::jlimit(720, 920, display->userArea.getHeight() - 80) };
    setSize(initialSize.x, initialSize.y);
    addAndMakeVisible(browser);
    browser.setWantsKeyboardFocus(true);
    if (!juce::WebBrowserComponent::areOptionsSupported(makeBrowserOptions()))
    {
        browserError.setText("The native web runtime could not start. On Windows, install Microsoft Edge WebView2 Runtime and reopen the plugin.", juce::dontSendNotification);
        browserError.setColour(juce::Label::textColourId, juce::Colours::white);
        browserError.setJustificationType(juce::Justification::centred);
        addAndMakeVisible(browserError);
    }
    browser.goToURL(juce::WebBrowserComponent::getResourceProviderRoot());
    startTimerHz(10);
}

LibertySpectralEditor::~LibertySpectralEditor()
{
    stopTimer();
    fileChooser.reset();
}

void LibertySpectralEditor::paint(juce::Graphics& graphics) { graphics.fillAll(juce::Colour(0xff101923)); }
void LibertySpectralEditor::resized()
{
    browser.setBounds(getLocalBounds());
    browserError.setBounds(getLocalBounds().reduced(40));
}

juce::var LibertySpectralEditor::withWindowState(juce::var state)
{
    windowPresentation.synchronise();
    if (auto* object = state.getDynamicObject())
    {
        object->setProperty("standalone", windowPresentation.isStandalone());
        object->setProperty("fullscreen", windowPresentation.isFullscreen());
        object->setProperty("fullscreenTransition", windowPresentation.isTransitioning());
    }
    return state;
}

juce::Result LibertySpectralEditor::setFullscreen(bool enabled)
{
    if (fileChooser || juce::Component::getCurrentlyModalComponent() != nullptr)
        return juce::Result::fail("Close the active dialog before changing fullscreen.");
    return windowPresentation.setFullscreen(enabled);
}

bool LibertySpectralEditor::LocalBrowser::pageAboutToLoad(const juce::String& url)
{
    return url.startsWithIgnoreCase(getResourceProviderRoot()) || url == "about:blank";
}

juce::WebBrowserComponent::Options LibertySpectralEditor::makeBrowserOptions()
{
    auto options = juce::WebBrowserComponent::Options()
        .withNativeIntegrationEnabled()
        .withResourceProvider([](const auto& path) { return resourceFor(path); })
        .withEventListener("libertyCommand", [this](const juce::var& request) { handleCommand(request); })
        .withUserScript("window.libertyNative = true;");
   #if JUCE_WINDOWS
    options = options.withBackend(juce::WebBrowserComponent::Options::Backend::webview2)
        .withWinWebView2Options(juce::WebBrowserComponent::Options::WinWebView2()
            .withUserDataFolder(juce::File::getSpecialLocation(juce::File::tempDirectory)
                .getChildFile("LibertySpectralStudio-WebView2")));
   #endif
    return options;
}

std::optional<juce::WebBrowserComponent::Resource> LibertySpectralEditor::resourceFor(const juce::String& request)
{
    auto path = request.upToFirstOccurrenceOf("?", false, false);
    if (path == "/" || path.isEmpty()) path = "/index.html";
    const auto utf8Path = path.toStdString();
    for (const auto& entry : liberty::resources::entries)
    {
        if (entry.path == utf8Path)
        {
            juce::WebBrowserComponent::Resource result;
            result.data.resize(entry.size);
            if (entry.size > 0) std::memcpy(result.data.data(), entry.data, entry.size);
            result.mimeType = juce::String(entry.mime.data(), entry.mime.size());
            return result;
        }
    }
    return std::nullopt;
}

void LibertySpectralEditor::respond(const juce::var& id, const juce::var& result, const juce::String& error)
{
    browser.emitEventIfBrowserIsVisible("libertyResponse", error.isEmpty()
        ? makeObject({ { "id", id }, { "result", result } })
        : makeObject({ { "id", id }, { "error", error } }));
}

void LibertySpectralEditor::handleCommand(const juce::var& request)
{
    const auto id = request["id"];
    try
    {
    const auto command = request["command"].toString();
    const auto arguments = request.hasProperty("args") ? request["args"] : request;
    juce::Result status = juce::Result::ok();
    if (command == "getState") { respond(id, withWindowState(processor.getNativeState())); return; }
    if (command == "setState") processor.saveInterfaceState(arguments["state"]);
    else if (command == "openAudio") { openAudio(id); return; }
    else if (command == "openProject") { openProject(id); return; }
    else if (command == "saveProject") { saveProject(id, arguments); return; }
    else if (command == "exportAudio") { exportAudio(id, arguments); return; }
    else if (command == "toggleFullscreen") status = setFullscreen(! windowPresentation.isFullscreen());
    else if (command == "setFullscreen")
    {
        if (! arguments["fullscreen"].isBool())
            status = juce::Result::fail("The fullscreen value must be a boolean.");
        else
            status = setFullscreen(static_cast<bool>(arguments["fullscreen"]));
    }
    else if (command == "loadAudio") status = processor.loadAudio(arguments["wavBase64"].toString(),
        arguments["name"].toString(), arguments["referenceWavBase64"].toString());
    else if (command == "restoreAudio")
    {
        juce::var payload;
        status = processor.restoreAudio(payload);
        respond(id, payload, status.failed() ? status.getErrorMessage() : juce::String());
        return;
    }
    else if (command == "play") status = processor.play(static_cast<double>(arguments["start"]),
        static_cast<double>(arguments["end"]), static_cast<bool>(arguments["loop"]));
    else if (command == "stop") processor.stop();
    else if (command == "seek") processor.seek(static_cast<double>(arguments["position"]));
    else if (command == "setOutput") processor.setOutput(static_cast<float>(arguments["gainDb"]), static_cast<bool>(arguments["bypass"]));
    else if (command == "startCapture") status = processor.startCapture();
    else if (command == "stopCapture")
    {
        juce::var payload;
        status = processor.stopCapture(payload);
        respond(id, payload, status.failed() ? status.getErrorMessage() : juce::String());
        return;
    }
    else { respond(id, {}, "Unknown native command: " + command); return; }
    respond(id, status.wasOk() ? withWindowState(processor.getNativeState()) : juce::var(), status.failed() ? status.getErrorMessage() : juce::String());
    }
    catch (const std::exception& error) { respond(id, {}, "Native operation failed: " + juce::String(error.what())); }
    catch (...) { respond(id, {}, "The native operation failed unexpectedly."); }
}

void LibertySpectralEditor::openAudio(const juce::var& id)
{
    if (fileChooser) { respond(id, {}, "A file dialog is already open."); return; }
    fileChooser = std::make_unique<juce::FileChooser>("Open audio / Ouvrir un fichier audio", juce::File(), "*.wav;*.wave;*.aif;*.aiff;*.flac", true);
    const juce::Component::SafePointer<LibertySpectralEditor> safe(this);
    fileChooser->launchAsync(juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles,
        [safe, id](const juce::FileChooser& chooser)
        {
            if (safe == nullptr) return;
            const auto file = chooser.getResult();
            juce::var payload;
            try
            {
                const auto result = file.existsAsFile() ? safe->processor.openFile(file, payload) : juce::Result::fail("Cancelled");
                safe->respond(id, payload, result.failed() ? result.getErrorMessage() : juce::String());
            }
            catch (const std::exception& error) { safe->respond(id, {}, "Audio import failed: " + juce::String(error.what())); }
            juce::MessageManager::callAsync([safe] { if (safe != nullptr) safe->fileChooser.reset(); });
        });
}

void LibertySpectralEditor::exportAudio(const juce::var& id, const juce::var& arguments)
{
    if (fileChooser) { respond(id, {}, "A file dialog is already open."); return; }
    auto bytes = std::make_shared<juce::MemoryBlock>();
    const auto decoded = LibertySpectralProcessor::decodeBase64(arguments["wavBase64"].toString(), *bytes);
    if (decoded.failed()) { respond(id, {}, decoded.getErrorMessage()); return; }
    auto name = juce::File::createLegalFileName(arguments.getProperty("name", "Liberty_Spectral_Export.wav").toString());
    if (!name.endsWithIgnoreCase(".wav")) name += ".wav";
    const auto initial = juce::File::getSpecialLocation(juce::File::userDocumentsDirectory).getChildFile(name);
    fileChooser = std::make_unique<juce::FileChooser>("Export WAV / Exporter le WAV", initial, "*.wav", true);
    const juce::Component::SafePointer<LibertySpectralEditor> safe(this);
    fileChooser->launchAsync(juce::FileBrowserComponent::saveMode | juce::FileBrowserComponent::canSelectFiles
            | juce::FileBrowserComponent::warnAboutOverwriting,
        [safe, id, bytes](const juce::FileChooser& chooser)
        {
            if (safe == nullptr) return;
            const auto file = chooser.getResult();
            if (file == juce::File()) safe->respond(id, {}, "Cancelled");
            else if (!file.replaceWithData(bytes->getData(), bytes->getSize())) safe->respond(id, {}, "Unable to write the exported file.");
            else safe->respond(id, makeObject({ { "saved", true }, { "path", file.getFullPathName() } }));
            juce::MessageManager::callAsync([safe] { if (safe != nullptr) safe->fileChooser.reset(); });
        });
}

void LibertySpectralEditor::openProject(const juce::var& id)
{
    if (fileChooser) { respond(id, {}, "A file dialog is already open."); return; }
    fileChooser = std::make_unique<juce::FileChooser>("Open project / Ouvrir un projet", juce::File(), "*.lss", true);
    const juce::Component::SafePointer<LibertySpectralEditor> safe(this);
    fileChooser->launchAsync(juce::FileBrowserComponent::openMode | juce::FileBrowserComponent::canSelectFiles,
        [safe, id](const juce::FileChooser& chooser)
        {
            if (safe == nullptr) return;
            const auto file = chooser.getResult();
            try
            {
                if (!file.existsAsFile()) safe->respond(id, {}, "Cancelled");
                else if (file.getSize() > 512ll * 1024ll * 1024ll) safe->respond(id, {}, "The project exceeds this build's 512 MiB transfer limit.");
                else safe->respond(id, makeObject({ { "name", file.getFileName() }, { "json", file.loadFileAsString() } }));
            }
            catch (const std::exception& error) { safe->respond(id, {}, "Project import failed: " + juce::String(error.what())); }
            juce::MessageManager::callAsync([safe] { if (safe != nullptr) safe->fileChooser.reset(); });
        });
}

void LibertySpectralEditor::saveProject(const juce::var& id, const juce::var& arguments)
{
    if (fileChooser) { respond(id, {}, "A file dialog is already open."); return; }
    const auto json = arguments["json"].toString();
    if (json.isEmpty()) { respond(id, {}, "The project is empty."); return; }
    if (json.getNumBytesAsUTF8() > 512u * 1024u * 1024u)
    {
        respond(id, {}, "The project exceeds this build's 512 MiB transfer limit."); return;
    }
    auto name = juce::File::createLegalFileName(arguments.getProperty("name", "Liberty_Spectral_Project.lss").toString());
    if (!name.endsWithIgnoreCase(".lss")) name += ".lss";
    const auto initial = juce::File::getSpecialLocation(juce::File::userDocumentsDirectory).getChildFile(name);
    fileChooser = std::make_unique<juce::FileChooser>("Save project / Enregistrer le projet", initial, "*.lss", true);
    const juce::Component::SafePointer<LibertySpectralEditor> safe(this);
    fileChooser->launchAsync(juce::FileBrowserComponent::saveMode | juce::FileBrowserComponent::canSelectFiles
            | juce::FileBrowserComponent::warnAboutOverwriting,
        [safe, id, json](const juce::FileChooser& chooser)
        {
            if (safe == nullptr) return;
            const auto file = chooser.getResult();
            if (file == juce::File()) safe->respond(id, {}, "Cancelled");
            else if (!file.replaceWithText(json, false, false, "\n")) safe->respond(id, {}, "Unable to save the project file.");
            else safe->respond(id, makeObject({ { "saved", true }, { "path", file.getFullPathName() } }));
            juce::MessageManager::callAsync([safe] { if (safe != nullptr) safe->fileChooser.reset(); });
        });
}

void LibertySpectralEditor::timerCallback()
{
    browser.emitEventIfBrowserIsVisible("libertyTransport", withWindowState(processor.getTransportState()));
    if (++collectionTick >= 10)
    {
        collectionTick = 0;
        processor.collectRetiredBuffers();
    }
}
