const { app, BrowserWindow, session } = require('electron');
const path = require('path');

// This tells electron to watch the entire project folder
require('electron-reload')(__dirname, {
  electron: path.join(__dirname, 'node_modules', '.bin', 'electron')
});

function createWindow() {
    const win = new BrowserWindow({
        width: 350,
        height: 500,
		resizable: false,
		frame: false,
		maximizable: false,
		fullscreenable: false,
		transparent: true,
        webPreferences: {
            contextIsolation: true,
        },
    });
    win.loadFile("index.html");
}

app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) => {
        if (permission === 'geolocation') {
            callback(true); // Automatically grant geolocation permissions
        } else {
            callback(false);
        }
    });
    createWindow();
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") {
        app.quit();
    }
});

// app.on("activate", () => {
//     if (BrowserWindow.getAllWindows().length === 0) {
//         createWindow();
//     }
// });