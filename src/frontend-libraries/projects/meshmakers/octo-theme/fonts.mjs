// The fonts @meshmakers/octo-theme ships (AB#8541): only the weights the Deep Sea theme uses, latin
// and latin-ext, from shared-ui/fonts. Shared by build.mjs and the package test.
export const FONT_WEIGHTS = { montserrat: [400, 500, 600, 700], roboto: [400, 500, 700], 'roboto-mono': [400, 500] };
export const FONT_LICENSES = ['montserrat-OFL.txt', 'roboto-OFL.txt', 'roboto-mono-OFL.txt'];

export function isThemeFont(fileName) {
  const match = /^(montserrat|roboto-mono|roboto)-latin(?:-ext)?-(\d+)-normal\.woff2$/.exec(fileName);
  return !!match && FONT_WEIGHTS[match[1]].includes(Number(match[2]));
}
