// Starts the built desktop app for the capture scripts, with its settings, Documents
// and Downloads folders in capture/.work, so taking screenshots doesn't touch your own
// projects or the app's remembered folders.
const { app } = require('electron');
const path = require('node:path');

const home = process.env.FWC_CAPTURE_HOME;
if (!home) throw new Error('FWC_CAPTURE_HOME is not set');
app.setPath('userData', path.join(home, 'userData'));
app.setPath('documents', path.join(home, 'Documents'));
app.setPath('downloads', path.join(home, 'Downloads'));

require(process.env.FWC_ELECTRON_MAIN);
