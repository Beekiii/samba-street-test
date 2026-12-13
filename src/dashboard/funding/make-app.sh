#!/bin/zsh -l
# Makes private/Samba Street.app, the Dock icon that opens the funding dashboard.
# Run this once on each laptop, and again if the project folder moves:
#   zsh src/dashboard/funding/make-app.sh
# Then drag the app from the private folder into the Dock.
set -e
cd "${0:A:h}/../../.."
app="private/Samba Street.app"
work=$(mktemp -d)

# The icon: the badge on a green square with the rounded corners of macOS.
node -e '
  const sharp = require("sharp");
  (async () => {
    const square = `<svg width="1024" height="1024"><rect x="100" y="100" width="824" height="824" rx="186" fill="#004b3b"/></svg>`;
    const badge = await sharp("public/images/logo.png").resize(664).toBuffer();
    await sharp(Buffer.from(square)).composite([{ input: badge }]).png().toFile(process.argv[1]);
  })();
' "$work/icon.png"
mkdir "$work/icon.iconset"
for size in 16 32 128 256 512; do
  sips -z $size $size "$work/icon.png" --out "$work/icon.iconset/icon_${size}x${size}.png" > /dev/null
  sips -z $((size * 2)) $((size * 2)) "$work/icon.png" --out "$work/icon.iconset/icon_${size}x${size}@2x.png" > /dev/null
done

# The app itself only runs open.sh, and shows a message if that goes wrong.
mkdir -p private
rm -rf "$app"
osacompile -o "$app" <<SCRIPT
try
	do shell script "/bin/zsh -l " & quoted form of "$PWD/src/dashboard/funding/open.sh"
on error reason
	display alert "The dashboard can't start" message reason
end try
SCRIPT
iconutil -c icns "$work/icon.iconset" -o "$app/Contents/Resources/applet.icns"
# Newer versions of macOS prefer their own drawing of a script. Without it they use ours.
rm -f "$app/Contents/Resources/Assets.car"
plist="$app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Delete :CFBundleIconName" "$plist" 2> /dev/null || true
/usr/libexec/PlistBuddy -c "Add :CFBundleIdentifier string charity.sambastreet.dashboard" "$plist" 2> /dev/null || true
codesign --force --sign - "$app" 2> /dev/null
rm -rf "$work"
echo "Made $PWD/$app. Drag it into the Dock."
