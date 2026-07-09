// Tipuri comune pentru toate driver-urile
export interface FiscalReceiptData {
  items: Array<{
    name: string;
    quantity: number;
    price: number;
    vat: number;
  }>;
  totalAmount: number;
  paymentMethod: 'cash' | 'card' | 'mixed';
  cashAmount?: number;
  cardAmount?: number;
  clientName?: string;
  clientPhone?: string;
  clientEmail?: string;
}

export interface ReceiptResult {
  success: boolean;
  receiptNumber?: string;
  error?: string;
}

export interface StatusResult {
  online: boolean;
  error?: string;
  message?: string;
}

export interface CancelResult {
  success: boolean;
  error?: string;
}

// Tipuri pentru rapoartele X și Z
export interface ReportResult {
  success: boolean;
  reportNumber?: string;
  reportData?: any;
  error?: string;
  message?: string;
}

export interface ReportXData {
  totalSales: number;
  totalVAT: number;
  cashSales: number;
  cardSales: number;
  transactionCount: number;
  startTime: string;
  endTime: string;
}

export interface ReportZData {
  totalSales: number;
  totalVAT: number;
  cashSales: number;
  cardSales: number;
  transactionCount: number;
  dailyStart: string;
  dailyEnd: string;
  resetCounter: boolean;
}

// NOUĂ FUNCȚIONALITATE POS
export interface POSActivationResult {
  success: boolean;
  transactionId?: string;
  amount?: number;
  error?: string;
  message?: string;
}

export interface POSStatus {
  available: boolean;
  connected: boolean;
  error?: string;
}

export interface CashRegisterConfig {
  enabled: boolean;
  provider: 'datecs' | 'ciel' | 'tremol' | 'smartbill' | 'custom' | 'partner' | 'daisy' | 'incotex';
  url: string;
  apiKey: string;
  storeId: string;
  vatRate: number;
  // Configurări specifice pentru fiecare provider
  additionalConfig?: Record<string, any>;
}

// Interfața pe care o implementează toate driver-urile
export interface CashRegisterDriver {
  issueReceipt(data: FiscalReceiptData): Promise<ReceiptResult>;
  checkStatus(): Promise<StatusResult>;
  cancelReceipt(receiptNumber: string): Promise<CancelResult>;
  
  // NOUĂ FUNCȚIONALITATE POS
  activatePOS?(amount: number, transactionType?: 'sale' | 'refund'): Promise<POSActivationResult>;
  checkPOSStatus?(): Promise<POSStatus>;
  cancelPOSTransaction?(transactionId: string): Promise<CancelResult>;
  
  // FUNCȚIONALITATE RAPOARTE X ȘI Z
  generateReportX?(): Promise<ReportResult>;
  generateReportZ?(): Promise<ReportResult>;
}
