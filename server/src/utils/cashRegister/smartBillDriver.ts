import axios from 'axios';
import { CashRegisterDriver, CashRegisterConfig, FiscalReceiptData, ReceiptResult, StatusResult, CancelResult, POSActivationResult, POSStatus, ReportResult } from './types';

export class SmartBillDriver implements CashRegisterDriver {
  private config: CashRegisterConfig;

  constructor(config: CashRegisterConfig) {
    this.config = config;
  }

  async issueReceipt(data: FiscalReceiptData): Promise<ReceiptResult> {
    try {
      // Format specific pentru SmartBill API
      const receiptData = {
        companyVatNumber: this.config.storeId,
        items: data.items.map(item => ({
          productName: item.name,
          quantity: item.quantity,
          price: item.price,
          vatPercentage: item.vat,
          total: item.quantity * item.price
        })),
        totalAmount: data.totalAmount,
        paymentMethod: data.paymentMethod,
        cashAmount: data.cashAmount || 0,
        cardAmount: data.cardAmount || 0,
        client: {
          name: data.clientName || '',
          phone: data.clientPhone || '',
          email: data.clientEmail || ''
        },
        issueDate: new Date().toISOString()
      };

      const response = await axios.post(
        `${this.config.url}/api/receipts`,
        receiptData,
        {
          headers: {
            'X-API-Key': this.config.apiKey,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      if (response.data.success) {
        return {
          success: true,
          receiptNumber: response.data.receiptNumber
        };
      } else {
        return {
          success: false,
          error: response.data.message || 'Eroare la emiterea bonului SmartBill'
        };
      }
    } catch (error: any) {
      return {
        success: false,
        error: this.handleError(error)
      };
    }
  }

  async checkStatus(): Promise<StatusResult> {
    try {
      const response = await axios.get(
        `${this.config.url}/api/status`,
        {
          headers: {
            'X-API-Key': this.config.apiKey
          },
          timeout: 5000
        }
      );

      return {
        online: response.data.connected === true
      };
    } catch (error) {
      return {
        online: false,
        error: 'Casa de marcat SmartBill nu este disponibilă'
      };
    }
  }

  async cancelReceipt(receiptNumber: string): Promise<CancelResult> {
    try {
      const response = await axios.post(
        `${this.config.url}/api/receipts/${receiptNumber}/cancel`,
        {},
        {
          headers: {
            'X-API-Key': this.config.apiKey,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      return {
        success: response.data.success
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.response?.data?.message || 'Eroare la anularea bonului SmartBill'
      };
    }
  }

  // NOUĂ FUNCȚIONALITATE POS pentru SmartBill
  async activatePOS(amount: number, transactionType: 'sale' | 'refund' = 'sale'): Promise<POSActivationResult> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          success: false,
          error: 'POS SmartBill nu este configurat sau activat'
        };
      }

      // Format specific pentru SmartBill POS
      const posData = {
        companyVatNumber: this.config.storeId,
        amount: amount,
        transactionType: transactionType,
        currency: 'RON',
        terminalId: this.config.storeId,
        issueDate: new Date().toISOString()
      };

      const response = await axios.post(
        `${this.config.url}/api/pos/activate`,
        posData,
        {
          headers: {
            'X-API-Key': this.config.apiKey || this.config.apiKey,
            'Content-Type': 'application/json'
          },
          timeout: 35000
        }
      );

      if (response.data.success) {
        return {
          success: true,
          transactionId: response.data.transactionId || response.data.reference,
          amount: amount,
          message: response.data.message || 'POS SmartBill activat cu succes'
        };
      } else {
        return {
          success: false,
          error: response.data.message || 'Eroare la activarea POS SmartBill'
        };
      }
    } catch (error: any) {
      return {
        success: false,
        error: this.handleError(error)
      };
    }
  }

  async checkPOSStatus(): Promise<POSStatus> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          available: false,
          connected: false,
          error: 'POS SmartBill nu este configurat'
        };
      }

      const response = await axios.get(
        `${this.config.url}/api/pos/status`,
        {
          headers: {
            'X-API-Key': this.config.apiKey || this.config.apiKey
          },
          timeout: 5000
        }
      );

      return {
        available: response.data.connected !== false,
        connected: response.data.connected !== false
      };
    } catch (error) {
      return {
        available: false,
        connected: false,
        error: 'Nu s-a putut verifica statusul POS SmartBill'
      };
    }
  }

  async cancelPOSTransaction(transactionId: string): Promise<CancelResult> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          success: false,
          error: 'POS SmartBill nu este configurat sau activat'
        };
      }

      const response = await axios.post(
        `${this.config.url}/api/pos/cancel`,
        {
          transactionId: transactionId,
          companyVatNumber: this.config.storeId
        },
        {
          headers: {
            'X-API-Key': this.config.apiKey || this.config.apiKey,
            'Content-Type': 'application/json'
          },
          timeout: 15000
        }
      );

      return {
        success: response.data.success,
        error: response.data.message
      };
    } catch (error: any) {
      return {
        success: false,
        error: this.handleError(error)
      };
    }
  }

  private handleError(error: any): string {
    if (error.code === 'ECONNREFUSED') {
      return 'Nu s-a putut conecta la casa de marcat/POS SmartBill';
    } else if (error.response) {
      return `Eroare SmartBill: ${error.response.data?.message || error.response.statusText}`;
    } else {
      return 'Eroare de comunicare cu casa de marcat/POS SmartBill';
    }
  }

  // FUNCȚIONALITATE RAPOARTE X ȘI Z
  async generateReportX(): Promise<ReportResult> {
    try {
      console.log('🔄 Generare Raport X prin SmartBill...');
      
      const response = await axios.post(
        `${this.config.url}/api/reports/x`,
        {
          company_id: this.config.storeId,
          timestamp: new Date().toISOString()
        },
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 15000
        }
      );

      if (response.data.success) {
        console.log('✅ Raport X generat cu succes:', response.data.report_number);
        return {
          success: true,
          reportNumber: response.data.report_number,
          reportData: response.data.report_data,
          message: 'Raportul X a fost generat cu succes'
        };
      } else {
        return {
          success: false,
          error: response.data.error || 'Eroare la generarea Raportului X'
        };
      }
    } catch (error: any) {
      console.error('❌ Eroare la generarea Raportului X:', error);
      return {
        success: false,
        error: this.handleError(error)
      };
    }
  }

  async generateReportZ(): Promise<ReportResult> {
    try {
      console.log('🔄 Generare Raport Z prin SmartBill...');
      
      const response = await axios.post(
        `${this.config.url}/api/reports/z`,
        {
          company_id: this.config.storeId,
          timestamp: new Date().toISOString(),
          reset_daily_counter: true
        },
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 15000
        }
      );

      if (response.data.success) {
        console.log('✅ Raport Z generat cu succes:', response.data.report_number);
        return {
          success: true,
          reportNumber: response.data.report_number,
          reportData: response.data.report_data,
          message: 'Raportul Z a fost generat cu succes și contorul zilnic a fost resetat'
        };
      } else {
        return {
          success: false,
          error: response.data.error || 'Eroare la generarea Raportului Z'
        };
      }
    } catch (error: any) {
      console.error('❌ Eroare la generarea Raportului Z:', error);
      return {
        success: false,
        error: this.handleError(error)
      };
    }
  }
}
