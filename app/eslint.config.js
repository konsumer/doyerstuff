// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config')
const expoConfig = require('eslint-config-expo/flat')

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*']
  },
  {
    rules: {
      // Animated values live in refs (useRef(new Animated.Value(0)).current), the standard React Native pattern
      'react-hooks/refs': 'off',
      'react-hooks/purity': 'off',
      'react-hooks/set-state-in-effect': 'off',
      // React Native <Text> isn't HTML: quotes and apostrophes are fine
      'react/no-unescaped-entities': 'off',
      // false positive on expo-notifications' re-exported enums (TypeScript checks these)
      'import/namespace': 'off'
    }
  }
])
