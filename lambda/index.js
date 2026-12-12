'use strict';

const Alexa = require('ask-sdk-core');
const { fetchSolarData } = require('./fusionsolar');
const { toDisplay, speech } = require('./format');
const { pushToDataStore } = require('./datastore');
const fullscreenDocument = require('./apl-fullscreen.json');

function supportsAPL(handlerInput) {
  const interfaces = handlerInput.requestEnvelope.context.System.device.supportedInterfaces || {};
  return Boolean(interfaces['Alexa.Presentation.APL']);
}

async function solarResponse(handlerInput, speakText) {
  console.log('ALEXA-USER-ID:', handlerInput.requestEnvelope.context.System.user.userId);
  let data;
  try {
    data = await fetchSolarData();
  } catch (err) {
    console.error('FusionSolar-Fehler:', err.message);
    const msg = err.code === 'NOT_CONFIGURED'
      ? 'Die FusionSolar-Verbindung ist noch nicht eingerichtet. Bitte die Kiosk-URL als Umgebungsvariable in der Lambda-Funktion setzen.'
      : 'Ich konnte die FusionSolar-Daten gerade nicht laden. Möglicherweise ist der Kiosk-Token abgelaufen. Bitte im FusionSolar-Portal einen neuen Kiosk-Link erzeugen.';
    return handlerInput.responseBuilder.speak(msg).getResponse();
  }
  const display = toDisplay(data);
  // Widget auf dem Gerät gleich mit aktualisieren (best effort).
  try {
    await pushToDataStore(handlerInput.requestEnvelope.context.System.user.userId, display);
  } catch (err) {
    console.error('Data-Store-Push fehlgeschlagen:', err.message);
  }
  const builder = handlerInput.responseBuilder.speak(speakText || speech(data));
  console.log('APL-SUPPORT:', supportsAPL(handlerInput), JSON.stringify(Object.keys(handlerInput.requestEnvelope.context.System.device.supportedInterfaces || {})));
  if (supportsAPL(handlerInput)) {
    builder.addDirective({
      type: 'Alexa.Presentation.APL.RenderDocument',
      token: 'solarFullscreen',
      document: fullscreenDocument,
      datasources: { solar: display },
    });
  }
  return builder.getResponse();
}

const LaunchRequestHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'LaunchRequest',
  handle: (h) => solarResponse(h),
};

const SolarStatusIntentHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest'
    && Alexa.getIntentName(h.requestEnvelope) === 'SolarStatusIntent',
  handle: (h) => solarResponse(h),
};

const TagesertragIntentHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest'
    && Alexa.getIntentName(h.requestEnvelope) === 'TagesertragIntent',
  handle: (h) => solarResponse(h),
};

const HelpIntentHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest'
    && Alexa.getIntentName(h.requestEnvelope) === 'AMAZON.HelpIntent',
  handle: (h) => h.responseBuilder
    .speak('Sage zum Beispiel: Wie viel Strom produziert die Anlage? Oder: Wie hoch ist der Tagesertrag?')
    .reprompt('Was möchtest du wissen?')
    .getResponse(),
};

const CancelAndStopIntentHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'IntentRequest'
    && ['AMAZON.CancelIntent', 'AMAZON.StopIntent'].includes(Alexa.getIntentName(h.requestEnvelope)),
  handle: (h) => h.responseBuilder.speak('Bis bald.').getResponse(),
};

const SessionEndedRequestHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'SessionEndedRequest',
  handle: (h) => h.responseBuilder.getResponse(),
};

/** Widget wurde installiert: sofort frische Daten in den Data Store pushen. */
const WidgetInstalledHandler = {
  canHandle: (h) => ['Alexa.DataStore.PackageManager.UsagesInstalled',
    'Alexa.DataStore.PackageManager.UsagesUpdated'].includes(Alexa.getRequestType(h.requestEnvelope)),
  async handle(h) {
    try {
      const data = await fetchSolarData();
      await pushToDataStore(h.requestEnvelope.context.System.user.userId, toDisplay(data));
    } catch (err) {
      console.error('Widget-Install-Push fehlgeschlagen:', err.message);
    }
    return h.responseBuilder.getResponse();
  },
};

const DataStoreErrorHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'Alexa.DataStore.DataStoreError',
  handle: (h) => {
    console.error('DataStoreError:', JSON.stringify(h.requestEnvelope.request));
    return h.responseBuilder.getResponse();
  },
};

const ErrorHandler = {
  canHandle: () => true,
  handle: (h, error) => {
    console.error('Skill-Fehler:', error);
    return h.responseBuilder.speak('Entschuldigung, da ist etwas schiefgelaufen.').getResponse();
  },
};

const skill = Alexa.SkillBuilders.custom()
  .addRequestHandlers(
    LaunchRequestHandler,
    SolarStatusIntentHandler,
    TagesertragIntentHandler,
    HelpIntentHandler,
    CancelAndStopIntentHandler,
    WidgetInstalledHandler,
    DataStoreErrorHandler,
    SessionEndedRequestHandler,
  )
  .addErrorHandlers(ErrorHandler)
  .create();

// Node.js 24+ in AWS Lambda supports no callback handlers,
// so wrap the skill in an async handler instead of .lambda().
exports.handler = async (event, context) => {
  // Zeitplan-Aufruf (EventBridge) ohne Alexa-Anfrage: nur Widget pushen.
  if (!event || !event.request) {
    const userId = process.env.ALEXA_USER_ID;
    if (!userId) throw new Error('ALEXA_USER_ID nicht gesetzt');
    const data = await fetchSolarData();
    await pushToDataStore(userId, toDisplay(data));
    console.log('Auto-Refresh: Widget aktualisiert.');
    return { ok: true };
  }
  return skill.invoke(event, context);
};
