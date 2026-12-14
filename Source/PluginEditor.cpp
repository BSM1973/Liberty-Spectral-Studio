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

class LibertySpectralEditor::StemJob final : public juce::Thread
{
public:
    StemJob(LibertySpectralEditor& editor, const juce::var& requestId,
            juce::MemoryBlock audio, juce::String quality)
        : Thread("Liberty source separation"), owner(&editor), id(requestId), input(std::move(audio)), qualityMode(std::move(quality)) {}

    ~StemJob() override
    {
        signalThreadShouldExit();
        // The worker observes cancellation while the child runs and between stems.
        // Join cooperatively; forcibly terminating a C++ thread can corrupt the host.
        waitForThreadToExit(-1);
    }

    void cancel() { signalThreadShouldExit(); }

    void run() override
    {
        try { runJob(); }
        catch (const std::exception& error) { finish({}, "Source separation failed: " + juce::String(error.what())); }
        catch (...) { finish({}, "Source separation failed unexpectedly."); }
    }

    void runJob()
    {
        const auto temporary = juce::File::getSpecialLocation(juce::File::tempDirectory)
            .getNonexistentChildFile("LibertySpectralSeparation", {}, false);
        const auto created = temporary.createDirectory();
        if (created.failed()) { finish({}, "Unable to create the separation working directory."); return; }
        struct DirectoryCleanup { juce::File directory; ~DirectoryCleanup() { directory.deleteRecursively(); } } guard { temporary };
        const auto cleanup = [&temporary] { temporary.deleteRecursively(); };
        const auto inputFile = temporary.getChildFile("input.wav");
        if (!inputFile.replaceWithData(input.getData(), input.getSize()))
        {
            cleanup(); finish({}, "Unable to write the separation input."); return;
        }
        input.reset();
        const auto engine = LibertySpectralProcessor::stemEngineDirectory();
       #if JUCE_WINDOWS
        const auto python = engine.getChildFile("venv/Scripts/python.exe");
       #else
        const auto python = engine.getChildFile("venv/bin/python");
       #endif
        juce::StringArray arguments { python.getFullPathName(), engine.getChildFile("stem_engine.py").getFullPathName(),
            "--input", inputFile.getFullPathName(), "--output", temporary.getFullPathName(), "--quality", qualityMode };
        juce::ChildProcess child;
        // No shell interpolation and no stdout pipe that can fill while the model runs.
        if (!child.start(arguments, 0))
        {
            cleanup(); finish({}, "Unable to start the installed source-separation engine."); return;
        }
        const auto deadline = juce::Time::getMillisecondCounterHiRes() + 30.0 * 60.0 * 1000.0;
        while (child.isRunning())
        {
            if (threadShouldExit() || juce::Time::getMillisecondCounterHiRes() > deadline)
            {
                child.kill();
                child.waitForProcessToFinish(2000);
                cleanup(); finish({}, threadShouldExit() ? "Cancelled" : "Separation exceeded the 30-minute limit.");
                return;
            }
            wait(50);
        }
        const auto manifestFile = temporary.getChildFile("result.json");
        const auto manifest = juce::JSON::parse(manifestFile);
        if (child.getExitCode() != 0 || !manifest.isObject() || !manifest["stems"].isArray())
        {
            const auto details = manifest.getProperty("error", "The source-separation engine returned no valid result.").toString();
            cleanup(); finish({}, details); return;
        }
        juce::Array<juce::var> stems;
        for (const auto& item : *manifest["stems"].getArray())
        {
            if (threadShouldExit()) { cleanup(); finish({}, "Cancelled"); return; }
            const auto relative = item["file"].toString();
            const auto stemFile = juce::File::isAbsolutePath(relative) ? juce::File(relative) : temporary.getChildFile(relative);
            if (!stemFile.isAChildOf(temporary) || !stemFile.existsAsFile() || stemFile.getSize() > 256ll * 1024ll * 1024ll)
            {
                cleanup(); finish({}, "The separation engine returned an invalid stem file."); return;
            }
            juce::MemoryBlock bytes;
            if (!stemFile.loadFileAsData(bytes))
            {
                cleanup(); finish({}, "Unable to read one of the separated stems."); return;
            }
            stems.add(makeObject({ { "name", item["name"] },
                { "wavBase64", juce::Base64::toBase64(bytes.getData(), bytes.getSize()) } }));
        }
        const auto result = makeObject({ { "sampleRate", manifest["sampleRate"] }, { "stems", juce::var(stems) } });
        cleanup();
        finish(result, {});
    }

private:
    void finish(const juce::var& result, const juce::String& error)
    {
        juce::MessageManager::callAsync([safe = owner, requestId = id, result, error]
        {
            if (safe != nullptr) safe->respond(requestId, result, error);
        });
    }

    juce::Component::SafePointer<LibertySpectralEditor> owner;
    juce::var id;
    juce::MemoryBlock input;
    juce::String qualityMode;
};

LibertySpectralEditor::LibertySpectralEditor(LibertySpectralProcessor& owner)
    : AudioProcessorEditor(owner), processor(owner), browser(makeBrowserOptions())
{
    setResizable(true, true);
    setResizeLimits(1100, 720, 3840, 2160);
    setSize(1500, 920);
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
    stemJob.reset();
    fileChooser.reset();
}

void LibertySpectralEditor::paint(juce::Graphics& graphics) { graphics.fillAll(juce::Colour(0xff101923)); }
void LibertySpectralEditor::resized()
{
    browser.setBounds(getLocalBounds());
    browserError.setBounds(getLocalBounds().reduced(40));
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
    if (command == "getState") { respond(id, processor.getNativeState()); return; }
    if (command == "setState") processor.saveInterfaceState(arguments["state"]);
    else if (command == "openAudio") { openAudio(id); return; }
    else if (command == "openProject") { openProject(id); return; }
    else if (command == "saveProject") { saveProject(id, arguments); return; }
    else if (command == "exportAudio") { exportAudio(id, arguments); return; }
    else if (command == "separateStems") { separateStems(id, arguments); return; }
    else if (command == "cancelSeparation") { if (stemJob) stemJob->cancel(); }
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
    respond(id, status.wasOk() ? processor.getNativeState() : juce::var(), status.failed() ? status.getErrorMessage() : juce::String());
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

void LibertySpectralEditor::separateStems(const juce::var& id, const juce::var& arguments)
{
    if (!LibertySpectralProcessor::isStemEngineReady())
    {
        respond(id, {}, "The music separation engine is not installed. Run the supplied stem-engine installer first.");
        return;
    }
    if (stemJob && stemJob->isThreadRunning()) { respond(id, {}, "A separation job is already running."); return; }
    juce::MemoryBlock bytes;
    const auto decoded = LibertySpectralProcessor::decodeBase64(arguments["wavBase64"].toString(), bytes);
    if (decoded.failed()) { respond(id, {}, decoded.getErrorMessage()); return; }
    auto quality = arguments.getProperty("quality", "balanced").toString();
    if (quality != "fast" && quality != "balanced" && quality != "detailed") quality = "balanced";
    stemJob = std::make_unique<StemJob>(*this, id, std::move(bytes), quality);
    stemJob->startThread();
}

void LibertySpectralEditor::timerCallback()
{
    browser.emitEventIfBrowserIsVisible("libertyTransport", processor.getTransportState());
    if (++collectionTick >= 10)
    {
        collectionTick = 0;
        processor.collectRetiredBuffers();
    }
}
