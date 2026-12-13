const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');
const demoOrigin = path.join(projectRoot, 'package.json');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(projectRoot);

// Resolve umean source + tentap/editor-web/build from the monorepo root.
config.watchFolders = [workspaceRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

// Pin app copies so Metro does not pick up the library workspace React.
// Do NOT set disableHierarchicalLookup — Expo nests packages like
// @expo/log-box under expo/node_modules and needs hierarchical lookup.
config.resolver.extraNodeModules = {
  react: path.resolve(projectRoot, 'node_modules/react'),
  'react-native': path.resolve(projectRoot, 'node_modules/react-native'),
  '@10play/tentap-editor': path.resolve(
    projectRoot,
    'node_modules/@10play/tentap-editor',
  ),
};

function shouldPinToDemo(moduleName) {
  return (
    moduleName === 'react' ||
    moduleName === 'react-native' ||
    moduleName === '@10play/tentap-editor' ||
    moduleName.startsWith('react/') ||
    moduleName.startsWith('react-native/') ||
    moduleName.startsWith('@10play/tentap-editor/')
  );
}

const previousResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  // 从 ../../src 引 toolbar 时，从 demo 起点解析，保留 RN 平台扩展
  if (shouldPinToDemo(moduleName)) {
    return context.resolveRequest(
      { ...context, originModulePath: demoOrigin },
      moduleName,
      platform,
    );
  }
  if (previousResolveRequest) {
    return previousResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
