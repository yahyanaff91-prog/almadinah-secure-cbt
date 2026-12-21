/**
 * Generates a Safe Exam Browser (.seb) XML Property List configuration file.
 * Schools can distribute this .seb file to exam lab computers so students
 * automatically launch into ALMADINAH SECURE CBT in true OS-level kiosk lockdown.
 */
export function generateSebConfigXml(options: {
  examTitle: string;
  startUrl: string;
  quitPasswordHash?: string;
}): string {
  const escapeXml = (str: string) =>
    str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  const safeUrl = escapeXml(options.startUrl);
  const safeTitle = escapeXml(options.examTitle);

  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE plist PUBLIC "-//Apple Computer//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<!-- ALMADINAH SECURE CBT - Safe Exam Browser Config for: ${safeTitle} -->
<plist version="1.0">
  <dict>
    <key>originatorVersion</key>
    <string>SEB_Win_3.7.0</string>
    <key>startURL</key>
    <string>${safeUrl}</string>
    <key>sebConfigPurpose</key>
    <integer>0</integer>
    <key>allowQuit</key>
    <true/>
    <key>ignoreExitKeys</key>
    <true/>
    <key>hashedQuitPassword</key>
    <string>${escapeXml(options.quitPasswordHash ?? "")}</string>
    <key>browserViewMode</key>
    <integer>1</integer>
    <key>mainBrowserWindowWidth</key>
    <string>100%</string>
    <key>mainBrowserWindowHeight</key>
    <string>100%</string>
    <key>enableBrowserWindowToolbar</key>
    <false/>
    <key>hideBrowserWindowToolbar</key>
    <true/>
    <key>showReloadButton</key>
    <true/>
    <key>showTime</key>
    <true/>
    <key>showInputLanguage</key>
    <false/>
    <key>allowSwitchToApplications</key>
    <false/>
    <key>enableAltTab</key>
    <false/>
    <key>enableAltEsc</key>
    <false/>
    <key>enableStartMenu</key>
    <false/>
    <key>enableCtrlEsc</key>
    <false/>
    <key>enablePrintScreen</key>
    <false/>
    <key>enableRightMouse</key>
    <false/>
    <key>allowBrowsingBackForward</key>
    <false/>
    <key>allowSpellCheck</key>
    <false/>
    <key>allowDictionaryLookup</key>
    <false/>
    <key>allowPDFPlugIn</key>
    <false/>
    <key>enablePrivateClipboard</key>
    <true/>
    <key>sendBrowserExamKey</key>
    <true/>
    <key>examSessionClearCookiesOnStart</key>
    <false/>
    <key>createNewDesktop</key>
    <true/>
    <key>killExplorerShell</key>
    <false/>
  </dict>
</plist>
`;
}
