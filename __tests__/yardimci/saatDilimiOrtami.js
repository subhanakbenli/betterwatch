/**
 * Jest ortamı: test dosyasının başındaki
 *   @jest-environment ./__tests__/yardimci/saatDilimiOrtami.js
 *   @jest-environment-options {"tz": "Europe/Berlin"}
 * ile dosyayı verilen saat diliminde koşar. Node, `process.env.TZ` atanınca saat dilimini
 * süreç içinde hemen değiştirir; her dosya kendi ortamını kurduğu için dosyalar birbirini etkilemez,
 * kapanışta eski değer geri yüklenir (aynı işçide sonra koşan dosyalar etkilenmesin diye).
 */
const { TestEnvironment } = require('jest-environment-node');

class SaatDilimiOrtami extends TestEnvironment {
  constructor(config, context) {
    super(config, context);
    const tz = config.projectConfig.testEnvironmentOptions.tz;
    if (typeof tz !== 'string' || tz.length === 0) {
      throw new Error('saatDilimiOrtami: @jest-environment-options içinde "tz" verilmeli');
    }
    this.oncekiTz = process.env.TZ;
    process.env.TZ = tz;
    this.global.process.env.TZ = tz;
  }

  async teardown() {
    if (this.oncekiTz === undefined) delete process.env.TZ;
    else process.env.TZ = this.oncekiTz;
    await super.teardown();
  }
}

module.exports = SaatDilimiOrtami;
