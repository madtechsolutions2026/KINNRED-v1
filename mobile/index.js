/**
 * App entry. Registers the root component and the background push handler
 * (must be registered here, outside React, so Android can run it headless).
 */
import 'react-native-gesture-handler';
import { AppRegistry } from 'react-native';
import { registerBackgroundPushHandler } from './src/lib/push';
import App from './src/App';
import { name as appName } from './app.json';

registerBackgroundPushHandler();
AppRegistry.registerComponent(appName, () => App);
