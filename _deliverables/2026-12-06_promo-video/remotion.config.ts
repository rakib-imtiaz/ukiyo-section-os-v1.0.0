import {Config} from '@remotion/cli/config';

// The Chrome Headless Shell that the repo's video/setup-guide project already has (node_modules is a
// junction to video/setup-guide/node_modules): Remotion never downloads a browser for this project.
Config.setBrowserExecutable(
  'C:/patrick_workspace/SHOPIFY_APP/themebot-desktop/video/setup-guide/node_modules/.remotion/chrome-headless-shell/win64/chrome-headless-shell-win64/chrome-headless-shell.exe',
);
Config.setConcurrency(2);
Config.setCachingEnabled(false); // no webpack cache on a nearly full disk
Config.setOverwriteOutput(true);
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(94);
Config.setCodec('h264');
Config.setPixelFormat('yuv420p');
