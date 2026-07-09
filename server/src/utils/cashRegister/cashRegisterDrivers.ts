// Driver-uri pentru diferite case de marcat din România
export { DatecsDriver } from './datecsDriver';
export { CielDriver } from './cielDriver';
export { TremolDriver } from './tremolDriver';
export { SmartBillDriver } from './smartBillDriver';
export { CustomDriver } from './customDriver';
export { PartnerDriver } from './partnerDriver';
export { DaisyDriver } from './daisyDriver';
export { IncotexDriver } from './incotexDriver';

// Factory pentru crearea driver-ului corect
export { createCashRegisterDriver } from './driverFactory';
