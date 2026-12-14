#include "PluginProcessor.h"
#include "PluginEditor.h"
#include <cstring>
#include <limits>

namespace
{
constexpr std::size_t maximumAudioBytes = 256u * 1024u * 1024u;
constexpr double maximumCaptureSeconds = 60.0;

juce::var object(std::initializer_list<std::pair<juce::Identifier, juce::var>> values)
{
    auto* result = new juce::DynamicObject();
    for (const auto& value : values) result->setProperty(value.first, value.second);
    return juce::var(result);
}
}

juce::AudioProcessorValueTreeState::ParameterLayout LibertySpectralProcessor::createParameters()
{
    juce::AudioProcessorValueTreeState::ParameterLayout result;
    result.add(std::make_unique<juce::AudioParameterFloat>(
        juce::ParameterID("outputDb", 1), "Output", juce::NormalisableRange<float>(-60.0f, 24.0f, 0.1f), 0.0f));
    result.add(std::make_unique<juce::AudioParameterBool>(juce::ParameterID("bypass", 1), "Bypass", false));
    return result;
}

LibertySpectralProcessor::LibertySpectralProcessor()
    : juce::AudioProcessor(BusesProperties().withInput("Input", juce::AudioChannelSet::stereo(), true)
                                         .withOutput("Output", juce::AudioChannelSet::stereo(), true)),
      parameters(*this, nullptr, "LibertySpectralState", createParameters())
{
    formats.registerBasicFormats();
    gainParameter = parameters.getRawParameterValue("outputDb");
    bypassParameter = parameters.getRawParameterValue("bypass");
    passThroughGain.setCurrentAndTargetValue(1.0f);
}

LibertySpectralProcessor::~LibertySpectralProcessor()
{
    cancelPendingUpdate();
    activeClip.store(nullptr);
    activeCapture.store(nullptr);
}

bool LibertySpectralProcessor::isBusesLayoutSupported(const BusesLayout& layout) const
{
    const auto output = layout.getMainOutputChannelSet();
    return (output == juce::AudioChannelSet::mono() || output == juce::AudioChannelSet::stereo())
        && output == layout.getMainInputChannelSet();
}

void LibertySpectralProcessor::prepareToPlay(double rate, int)
{
    // A host-rate change ends a capture rather than mixing two rates in one file.
    if (std::abs(rate - hostSampleRate.load()) > 0.1) activeCapture.store(nullptr);
    hostSampleRate.store(rate > 0.0 ? rate : 48000.0);
    passThroughGain.reset(hostSampleRate.load(), 0.02);
    passThroughGain.setCurrentAndTargetValue(juce::Decibels::decibelsToGain(gainParameter->load()));
    audioPrepared.store(true);
}

void LibertySpectralProcessor::releaseResources()
{
    audioPrepared.store(false);
    transport.stop();
    activeCapture.store(nullptr);
}

const liberty::AudioClip* LibertySpectralProcessor::acquireClip() noexcept
{
    const liberty::AudioClip* result;
    do
    {
        result = activeClip.load();
        clipInUse.store(result);
    } while (result != activeClip.load());
    return result;
}

LibertySpectralProcessor::CaptureSession* LibertySpectralProcessor::acquireCapture() noexcept
{
    CaptureSession* result;
    do
    {
        result = activeCapture.load();
        captureInUse.store(result);
    } while (result != activeCapture.load());
    return result;
}

void LibertySpectralProcessor::processBlock(juce::AudioBuffer<float>& buffer, juce::MidiBuffer& midi)
{
    juce::ScopedNoDenormals noDenormals;
    midi.clear();
    const auto count = buffer.getNumSamples();
    const auto inputs = getTotalNumInputChannels();
    const auto outputs = getTotalNumOutputChannels();

    // Capture the real input before preview replaces the output. The session buffer
    // is allocated on the message thread, and the callback only appends samples.
    if (auto* capture = acquireCapture())
    {
        const auto available = capture->data.getNumSamples() - capture->cursor;
        const auto toCopy = std::min(count, available);
        if (toCopy > 0)
        {
            for (int channel = 0; channel < capture->data.getNumChannels(); ++channel)
            {
                if (inputs > 0)
                    capture->data.copyFrom(channel, capture->cursor, buffer,
                        std::min(channel, inputs - 1), 0, toCopy);
                else
                    capture->data.clear(channel, capture->cursor, toCopy);
            }
            capture->cursor += toCopy;
            capture->publishedFrames.store(capture->cursor, std::memory_order_release);
        }
        if (capture->cursor >= capture->data.getNumSamples()) capture->full.store(true);
    }
    captureInUse.store(nullptr);

    for (int channel = inputs; channel < outputs; ++channel) buffer.clear(channel, 0, count);
    const auto bypassed = bypassParameter->load() >= 0.5f;
    const auto gain = juce::Decibels::decibelsToGain(gainParameter->load());
    const auto* clip = acquireClip();
    if (transport.isPlaying() && clip != nullptr)
    {
        buffer.clear();
        transport.render(clip, buffer.getArrayOfWritePointers(), outputs, count, hostSampleRate.load(), gain, bypassed);
    }
    else
    {
        // Consume pending seek requests even while stopped, without modifying input.
        transport.render(clip, buffer.getArrayOfWritePointers(), outputs, 0, hostSampleRate.load(), gain, bypassed);
        passThroughGain.setTargetValue(bypassed ? 1.0f : gain);
        for (int frame = 0; frame < count; ++frame)
        {
            const auto frameGain = passThroughGain.getNextValue();
            for (int channel = 0; channel < outputs; ++channel)
                buffer.setSample(channel, frame, buffer.getSample(channel, frame) * frameGain);
        }
    }
    clipInUse.store(nullptr);
    for (int channel = 0; channel < 2; ++channel)
        outputPeak[static_cast<std::size_t>(channel)].store(channel < outputs ? buffer.getMagnitude(channel, 0, count) : 0.0f);
}

juce::AudioProcessorEditor* LibertySpectralProcessor::createEditor()
{
    return new LibertySpectralEditor(*this);
}

juce::Result LibertySpectralProcessor::decodeBase64(const juce::String& text, juce::MemoryBlock& bytes)
{
    if (text.isEmpty()) return juce::Result::fail("No audio data was supplied.");
    if (static_cast<std::size_t>(text.length()) > maximumAudioBytes * 4 / 3 + 16)
        return juce::Result::fail("This audio exceeds the 256 MiB native transfer limit. Import a shorter region.");
    juce::MemoryOutputStream stream(bytes, false);
    if (!juce::Base64::convertFromBase64(stream, text))
        return juce::Result::fail("The audio transfer is not valid base64.");
    return juce::Result::ok();
}

juce::Result LibertySpectralProcessor::readClip(juce::AudioFormatReader& reader,
                                              std::unique_ptr<liberty::AudioClip>& destination)
{
    if (reader.numChannels < 1 || reader.numChannels > 2)
        return juce::Result::fail("Import a mono or stereo file. Multichannel audio is not supported by this build.");
    if (reader.sampleRate < 8000.0 || reader.sampleRate > 384000.0 || reader.lengthInSamples < 1)
        return juce::Result::fail("The audio file has an invalid or unsupported sample rate or length.");
    const auto bytes = static_cast<std::uint64_t>(reader.lengthInSamples) * reader.numChannels * sizeof(float);
    if (bytes > maximumAudioBytes || reader.lengthInSamples > std::numeric_limits<int>::max())
        return juce::Result::fail("This audio exceeds the 256 MiB native buffer limit. Import a shorter region.");
    auto clip = std::make_unique<liberty::AudioClip>();
    clip->sampleRate = reader.sampleRate;
    clip->channels.resize(reader.numChannels);
    std::array<float*, 2> pointers {};
    for (unsigned int channel = 0; channel < reader.numChannels; ++channel)
    {
        clip->channels[channel].resize(static_cast<std::size_t>(reader.lengthInSamples));
        pointers[channel] = clip->channels[channel].data();
    }
    if (!reader.read(pointers.data(), static_cast<int>(reader.numChannels), 0, static_cast<int>(reader.lengthInSamples)))
        return juce::Result::fail("The audio decoder could not read this file.");
    for (auto& channel : clip->channels)
        for (auto& sample : channel)
            if (!std::isfinite(sample)) sample = 0.0f;
    destination = std::move(clip);
    return juce::Result::ok();
}

juce::Result LibertySpectralProcessor::encodeClip(const liberty::AudioClip& clip,
                                                const juce::String& name, juce::var& result)
{
    juce::MemoryBlock bytes;
    auto stream = std::make_unique<juce::MemoryOutputStream>(bytes, false);
    juce::WavAudioFormat format;
    std::unique_ptr<juce::AudioFormatWriter> writer(format.createWriterFor(stream.get(), clip.sampleRate,
        static_cast<unsigned int>(clip.channels.size()), 32, {}, 0));
    if (!writer) return juce::Result::fail("Unable to create the audio transfer WAV.");
    stream.release(); // AudioFormatWriter owns and closes it.
    std::array<const float*, 2> pointers {};
    for (std::size_t channel = 0; channel < clip.channels.size(); ++channel) pointers[channel] = clip.channels[channel].data();
    if (!writer->writeFromFloatArrays(pointers.data(), static_cast<int>(clip.channels.size()), static_cast<int>(clip.frames())))
        return juce::Result::fail("Unable to encode the audio transfer WAV.");
    writer.reset(); // Finalise the RIFF length before encoding.
    result = object({ { "name", name }, { "wavBase64", juce::Base64::toBase64(bytes.getData(), bytes.getSize()) },
                      { "sampleRate", clip.sampleRate }, { "channels", static_cast<int>(clip.channels.size()) },
                      { "duration", clip.duration() } });
    return juce::Result::ok();
}

void LibertySpectralProcessor::publishClip(std::unique_ptr<liberty::AudioClip> clip, const juce::String& name)
{
    transport.stop();
    auto previous = std::move(clipOwner);
    clipOwner = std::move(clip);
    activeClip.store(clipOwner.get());
    if (previous) retiredClips.push_back(std::move(previous));
    { const juce::ScopedLock lock(interfaceStateLock); sourceName = name; }
    transport.seek(0.0);
    collectRetiredBuffers();
}

juce::Result LibertySpectralProcessor::loadAudio(const juce::String& encoded, const juce::String& name,
                                              const juce::String& referenceEncoded)
{
    juce::MemoryBlock bytes, referenceBytes;
    const auto decoded = decodeBase64(encoded, bytes);
    if (decoded.failed()) return decoded;
    if (referenceEncoded.isNotEmpty())
    {
        const auto referenceDecoded = decodeBase64(referenceEncoded, referenceBytes);
        if (referenceDecoded.failed()) return referenceDecoded;
    }
    cancelPendingUpdate();
    {
        const juce::ScopedLock lock(interfaceStateLock);
        pendingAudioRestore.reset(); pendingReferenceRestore.reset(); pendingStateRestore = false;
    }
    return installAudioBytes(std::move(bytes), name, std::move(referenceBytes));
}

juce::Result LibertySpectralProcessor::installAudioBytes(juce::MemoryBlock bytes, const juce::String& name,
                                                      juce::MemoryBlock referenceBytes)
{
    auto stream = std::make_unique<juce::MemoryInputStream>(bytes, false);
    std::unique_ptr<juce::AudioFormatReader> reader(formats.createReaderFor(std::move(stream)));
    if (!reader) return juce::Result::fail("The transferred data is not a supported WAV, AIFF or FLAC stream.");
    std::unique_ptr<liberty::AudioClip> clip;
    const auto read = readClip(*reader, clip);
    if (read.failed()) return read;
    if (!referenceBytes.isEmpty())
    {
        auto referenceStream = std::make_unique<juce::MemoryInputStream>(referenceBytes, false);
        std::unique_ptr<juce::AudioFormatReader> referenceReader(formats.createReaderFor(std::move(referenceStream)));
        if (!referenceReader) return juce::Result::fail("The bypass reference is not a supported audio stream.");
        const auto referenceRead = readClip(*referenceReader, clip->reference);
        if (referenceRead.failed()) return referenceRead;
    }
    const auto resolvedName = name.isNotEmpty() ? name : "Edited audio";
    // Host state retains the exact loaded WAV. Encoding/copying is never part of processBlock.
    {
        const juce::ScopedLock lock(interfaceStateLock);
        storedAudio = std::make_shared<const juce::MemoryBlock>(std::move(bytes));
        storedReferenceAudio = referenceBytes.isEmpty() ? nullptr
            : std::make_shared<const juce::MemoryBlock>(std::move(referenceBytes));
        sourceName = resolvedName;
        restoreError.clear();
    }
    publishClip(std::move(clip), resolvedName);
    return juce::Result::ok();
}

juce::Result LibertySpectralProcessor::restoreAudio(juce::var& payload)
{
    handleUpdateNowIfNeeded();
    std::shared_ptr<const juce::MemoryBlock> bytes, referenceBytes;
    juce::String name, error;
    {
        const juce::ScopedLock lock(interfaceStateLock);
        bytes = storedAudio; referenceBytes = storedReferenceAudio; name = sourceName; error = restoreError;
    }
    if (error.isNotEmpty()) return juce::Result::fail(error);
    if (!bytes || bytes->isEmpty()) return juce::Result::fail("No audio was saved in this host instance.");
    payload = object({ { "name", name }, { "wavBase64", juce::Base64::toBase64(bytes->getData(), bytes->getSize()) },
        { "sampleRate", clipOwner ? clipOwner->sampleRate : hostSampleRate.load() },
        { "duration", clipOwner ? clipOwner->duration() : 0.0 }, { "restoredMix", true } });
    if (referenceBytes && !referenceBytes->isEmpty())
        payload.getDynamicObject()->setProperty("referenceWavBase64",
            juce::Base64::toBase64(referenceBytes->getData(), referenceBytes->getSize()));
    return juce::Result::ok();
}

void LibertySpectralProcessor::handleAsyncUpdate()
{
    std::shared_ptr<const juce::MemoryBlock> bytes, referenceBytes;
    juce::String name;
    {
        const juce::ScopedLock lock(interfaceStateLock);
        if (!pendingStateRestore) return;
        pendingStateRestore = false;
        bytes = std::move(pendingAudioRestore); referenceBytes = std::move(pendingReferenceRestore); name = sourceName;
    }
    if (bytes)
    {
        const auto result = installAudioBytes(*bytes, name, referenceBytes ? *referenceBytes : juce::MemoryBlock());
        if (result.failed())
        {
            const juce::ScopedLock lock(interfaceStateLock);
            restoreError = "The saved mix could not be restored: " + result.getErrorMessage();
        }
    }
    else publishClip({}, name);
}

juce::Result LibertySpectralProcessor::openFile(const juce::File& file, juce::var& payload)
{
    std::unique_ptr<juce::AudioFormatReader> reader(formats.createReaderFor(file));
    if (!reader) return juce::Result::fail("This audio format is not supported. Use WAV, AIFF or FLAC.");
    std::unique_ptr<liberty::AudioClip> clip;
    const auto read = readClip(*reader, clip);
    if (read.failed()) return read;
    return encodeClip(*clip, file.getFileName(), payload);
}

LibertySpectralProcessor::CaptureSession::CaptureSession(double rate)
    : sampleRate(rate), data(2, static_cast<int>(std::ceil(rate * maximumCaptureSeconds)))
{
    // Allocation occurs before publishing. The callback overwrites each captured frame.
}

juce::Result LibertySpectralProcessor::startCapture()
{
    if (!audioPrepared.load())
        return juce::Result::fail("The audio device or DAW must be running before capture can begin.");
    if (activeCapture.load() != nullptr)
        return juce::Result::fail("A capture is already running.");
    auto capture = std::make_unique<CaptureSession>(hostSampleRate.load());
    if (captureOwner) retiredCaptures.push_back(std::move(captureOwner));
    captureOwner = std::move(capture);
    activeCapture.store(captureOwner.get());
    collectRetiredBuffers();
    return juce::Result::ok();
}

juce::Result LibertySpectralProcessor::stopCapture(juce::var& payload)
{
    activeCapture.store(nullptr);
    if (!captureOwner) return juce::Result::fail("There is no captured audio.");
    // Only the published prefix is copied. A block already in flight can append
    // beyond this prefix, but cannot modify the samples being read here.
    const auto count = captureOwner->publishedFrames.load(std::memory_order_acquire);
    if (count < 1) return juce::Result::fail("No audio arrived. Start playback in the host, then capture again.");
    liberty::AudioClip clip;
    clip.sampleRate = captureOwner->sampleRate;
    for (int channel = 0; channel < captureOwner->data.getNumChannels(); ++channel)
        clip.channels.emplace_back(captureOwner->data.getReadPointer(channel), captureOwner->data.getReadPointer(channel) + count);
    return encodeClip(clip, "Captured_Audio.wav", payload);
}

juce::Result LibertySpectralProcessor::play(double start, double end, bool shouldLoop)
{
    if (!clipOwner) return juce::Result::fail("Load audio before starting preview.");
    if (!audioPrepared.load()) return juce::Result::fail("The audio device or DAW is not running.");
    const auto duration = clipOwner->duration();
    transport.play(std::clamp(start, 0.0, duration), end > start ? std::min(end, duration) : duration, shouldLoop);
    return juce::Result::ok();
}

void LibertySpectralProcessor::setOutput(float db, bool bypass)
{
    if (auto* parameter = parameters.getParameter("outputDb"))
        parameter->setValueNotifyingHost(parameter->convertTo0to1(juce::jlimit(-60.0f, 24.0f, db)));
    if (auto* parameter = parameters.getParameter("bypass")) parameter->setValueNotifyingHost(bypass ? 1.0f : 0.0f);
}

void LibertySpectralProcessor::collectRetiredBuffers()
{
    const auto* clipHazard = clipInUse.load();
    retiredClips.erase(std::remove_if(retiredClips.begin(), retiredClips.end(),
        [clipHazard](const auto& clip) { return clip.get() != clipHazard; }), retiredClips.end());
    const auto* captureHazard = captureInUse.load();
    retiredCaptures.erase(std::remove_if(retiredCaptures.begin(), retiredCaptures.end(),
        [captureHazard](const auto& capture) { return capture.get() != captureHazard; }), retiredCaptures.end());
}

juce::File LibertySpectralProcessor::stemEngineDirectory()
{
    return juce::File::getSpecialLocation(juce::File::userApplicationDataDirectory)
        .getChildFile("LibertyMusicSoftware/SpectralStudio/stem-engine");
}

bool LibertySpectralProcessor::isStemEngineReady()
{
    const auto directory = stemEngineDirectory();
   #if JUCE_WINDOWS
    const auto python = directory.getChildFile("venv/Scripts/python.exe");
   #else
    const auto python = directory.getChildFile("venv/bin/python");
   #endif
    return python.existsAsFile() && directory.getChildFile("stem_engine.py").existsAsFile()
        && directory.getChildFile("ready.json").existsAsFile();
}

juce::var LibertySpectralProcessor::getTransportState() const
{
    auto* capture = activeCapture.load();
    return object({ { "native", true }, { "version", "0.1.1" }, { "sampleRate", hostSampleRate.load() },
        { "playing", transport.isPlaying() }, { "position", transport.position() },
        { "capturing", capture != nullptr && !capture->full.load() },
        { "captureFull", capture != nullptr && capture->full.load() },
        { "captureSeconds", capture != nullptr ? capture->publishedFrames.load() / capture->sampleRate : 0.0 },
        { "captureLimitSeconds", maximumCaptureSeconds }, { "audioReady", audioPrepared.load() },
        { "duration", clipOwner ? clipOwner->duration() : 0.0 },
        { "outputDb", gainParameter->load() }, { "bypass", bypassParameter->load() >= 0.5f },
        { "peakL", outputPeak[0].load() }, { "peakR", outputPeak[1].load() } });
}

juce::var LibertySpectralProcessor::getNativeState() const
{
    juce::String saved, name, restoreFailure;
    bool hasStoredAudio = false, hasStoredReference = false, restoring = false;
    {
        const juce::ScopedLock lock(interfaceStateLock);
        saved = interfaceStateJson; name = sourceName; restoreFailure = restoreError;
        hasStoredAudio = storedAudio != nullptr; hasStoredReference = storedReferenceAudio != nullptr;
        restoring = pendingStateRestore;
    }
    auto state = getTransportState();
    auto* properties = state.getDynamicObject();
    properties->setProperty("sourceName", name);
    properties->setProperty("uiState", juce::JSON::parse(saved));
    properties->setProperty("stemEngineReady", isStemEngineReady());
    properties->setProperty("hasStoredAudio", hasStoredAudio);
    properties->setProperty("hasStoredReference", hasStoredReference);
    properties->setProperty("restoringAudio", restoring);
    properties->setProperty("restoreError", restoreFailure);
    properties->setProperty("stemEnginePath", stemEngineDirectory().getFullPathName());
    return state;
}

void LibertySpectralProcessor::saveInterfaceState(const juce::var& state)
{
    const juce::ScopedLock lock(interfaceStateLock);
    interfaceStateJson = state.isString() ? state.toString() : juce::JSON::toString(state, true);
}

void LibertySpectralProcessor::getStateInformation(juce::MemoryBlock& destination)
{
    auto state = parameters.copyState();
    std::shared_ptr<const juce::MemoryBlock> audio, referenceAudio;
    {
        const juce::ScopedLock lock(interfaceStateLock);
        state.setProperty("interface", interfaceStateJson, nullptr);
        state.setProperty("sourceName", sourceName, nullptr);
        audio = storedAudio; referenceAudio = storedReferenceAudio;
    }
    if (auto xml = state.createXml())
    {
        const auto text = xml->toString();
        const auto xmlBytes = text.getNumBytesAsUTF8();
        destination.reset();
        juce::MemoryOutputStream stream(destination, false);
        stream.write("LSSSTATE", 8);
        stream.writeInt(2);
        stream.writeInt(static_cast<int>(xmlBytes));
        stream.writeInt64(audio ? static_cast<juce::int64>(audio->getSize()) : 0);
        stream.writeInt64(referenceAudio ? static_cast<juce::int64>(referenceAudio->getSize()) : 0);
        stream.write(text.toRawUTF8(), xmlBytes);
        if (audio) stream.write(audio->getData(), audio->getSize());
        if (referenceAudio) stream.write(referenceAudio->getData(), referenceAudio->getSize());
    }
}

void LibertySpectralProcessor::setStateInformation(const void* data, int bytes)
{
    std::unique_ptr<juce::XmlElement> xml;
    std::shared_ptr<const juce::MemoryBlock> audio, referenceAudio;
    if (data != nullptr && bytes >= 24 && std::memcmp(data, "LSSSTATE", 8) == 0)
    {
        juce::MemoryInputStream stream(data, static_cast<std::size_t>(bytes), false);
        stream.setPosition(8);
        const auto version = stream.readInt();
        const auto xmlBytes = stream.readInt();
        const auto audioBytes = stream.readInt64();
        if (version != 1 && version != 2) return;
        const auto headerBytes = version == 2 ? 32 : 24;
        if (bytes < headerBytes) return;
        const auto referenceBytes = version == 2 ? stream.readInt64() : 0;
        if (xmlBytes < 1 || audioBytes < 0 || referenceBytes < 0 || (referenceBytes > 0 && audioBytes == 0)
            || static_cast<std::uint64_t>(xmlBytes) > maximumAudioBytes
            || static_cast<std::uint64_t>(audioBytes) > maximumAudioBytes
            || static_cast<std::uint64_t>(referenceBytes) > maximumAudioBytes
            || static_cast<juce::int64>(headerBytes) + xmlBytes + audioBytes + referenceBytes > bytes) return;
        const auto* raw = static_cast<const char*>(data);
        xml = juce::parseXML(juce::String::fromUTF8(raw + headerBytes, xmlBytes));
        if (audioBytes > 0)
            audio = std::make_shared<const juce::MemoryBlock>(raw + headerBytes + xmlBytes, static_cast<std::size_t>(audioBytes));
        if (referenceBytes > 0)
            referenceAudio = std::make_shared<const juce::MemoryBlock>(raw + headerBytes + xmlBytes + audioBytes,
                                                                     static_cast<std::size_t>(referenceBytes));
    }
    else xml = getXmlFromBinary(data, bytes);
    if (xml)
    {
        auto state = juce::ValueTree::fromXml(*xml);
        if (state.hasType("LibertySpectralState"))
        {
            {
                const juce::ScopedLock lock(interfaceStateLock);
                interfaceStateJson = state.getProperty("interface", "{}").toString();
                sourceName = state.getProperty("sourceName", "Restored mix.wav").toString();
                storedAudio = audio;
                storedReferenceAudio = referenceAudio;
                pendingAudioRestore = audio;
                pendingReferenceRestore = referenceAudio;
                pendingStateRestore = true;
                restoreError.clear();
            }
            parameters.replaceState(state);
            triggerAsyncUpdate();
        }
    }
}

juce::AudioProcessor* JUCE_CALLTYPE createPluginFilter() { return new LibertySpectralProcessor(); }
