import assert from 'node:assert/strict';
import test from 'node:test';
import { syncAuthSchema } from '../../src/modules/auth/auth.validation';
import { updateMyProfileSchema } from '../../src/modules/users/user.validation';
import { isSamplePhone } from '../../src/utils/sample_phone';

test('the example number older apps send never replaces a real one', () => {
  for (const phone of ['0300-5551234', '03005551234', '+92 300 5551234']) {
    assert.equal(isSamplePhone(phone), true, phone);
  }
  for (const phone of ['0300-5551235', '0301-5551234', '', null, undefined]) {
    assert.equal(isSamplePhone(phone), false, String(phone));
  }

  for (const schema of [syncAuthSchema, updateMyProfileSchema]) {
    // Undefined leaves the saved number as it is.
    assert.equal(schema.parse({ phone: '0300-5551234' }).phone, undefined);
    assert.equal(schema.parse({ phone: '0301-2345678' }).phone, '0301-2345678');
    assert.equal(schema.parse({ phone: null }).phone, null);
  }
});
