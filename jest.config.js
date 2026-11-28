// Domain ve data katmanı saf TS: React Native ortamı gerekmez, Node ortamı yeter.
// Böylece testler Node 24'ün yerleşik `node:sqlite` modülüyle gerçek bir veri tabanı kullanabilir.
module.exports = {
  testEnvironment: 'node',
  // __tests__/yardimci/ test değil, test yardımcısı (veri tabanı uyarlayıcısı, saat dilimi ortamı, örnek yemekler).
  testPathIgnorePatterns: ['/node_modules/', '/__tests__/yardimci/'],
  transform: {
    '^.+\\.[jt]sx?$': ['babel-jest', { presets: ['babel-preset-expo'] }],
  },
};
