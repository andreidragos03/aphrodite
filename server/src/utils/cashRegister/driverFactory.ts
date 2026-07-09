import { CashRegisterDriver, CashRegisterConfig } from './types';
import { DatecsDriver } from './datecsDriver';
import { CielDriver } from './cielDriver';
import { TremolDriver } from './tremolDriver';
import { SmartBillDriver } from './smartBillDriver';
import { CustomDriver } from './customDriver';
import { PartnerDriver } from './partnerDriver';
import { DaisyDriver } from './daisyDriver';
import { IncotexDriver } from './incotexDriver';

export function createCashRegisterDriver(config: CashRegisterConfig): CashRegisterDriver {
  if (!config.enabled) {
    throw new Error('Casa de marcat nu este activată');
  }

  switch (config.provider) {
    case 'datecs':
      return new DatecsDriver(config);
    case 'ciel':
      return new CielDriver(config);
    case 'tremol':
      return new TremolDriver(config);
    case 'smartbill':
      return new SmartBillDriver(config);
    case 'custom':
      return new CustomDriver(config);
    case 'partner':
      return new PartnerDriver(config);
    case 'daisy':
      return new DaisyDriver(config);
    case 'incotex':
      return new IncotexDriver(config);
    default:
      throw new Error(`Provider necunoscut: ${config.provider}`);
  }
}
