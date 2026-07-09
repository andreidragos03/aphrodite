import axios from 'axios';
import { CashRegisterDriver, CashRegisterConfig, FiscalReceiptData, ReceiptResult, StatusResult, CancelResult, POSActivationResult, POSStatus, ReportResult } from './types';

export class TremolDriver implements CashRegisterDriver {
  private config: CashRegisterConfig;

  constructor(config: CashRegisterConfig) {
    this.config = config;
  }

  async issueReceipt(data: FiscalReceiptData): Promise<ReceiptResult> {
    try {
      // Format specific pentru Tremol API
      const receiptData = {
        store_id: this.config.storeId,
        receipt_items: data.items.map(item => ({
          item_name: item.name,
          quantity: item.quantity,
          price: item.price,
          vat_rate: item.vat,
          total: item.quantity * item.price
        })),
        total: data.totalAmount,
        payment_method: data.paymentMethod,
        cash: data.cashAmount || 0,
        card: data.cardAmount || 0,
        client: {
          name: data.clientName || '',
          phone: data.clientPhone || '',
          email: data.clientEmail || ''
        },
        timestamp: new Date().toISOString()
      };

      const response = await axios.post(
        `${this.config.url}/api/receipts/issue`,
        receiptData,
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 10000
        }
      );

      if (response.data.success) {
        return {
          success: true,
          receiptNumber: response.data.receipt_number
        };
      } else {
        return {
          success: false,
          error: response.data.error || 'Eroare la emiterea bonului Tremol'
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
            'Authorization': `Bearer ${this.config.apiKey}`
          },
          timeout: 5000
        }
      );

      return {
        online: response.data.online === true
      };
    } catch (error) {
      return {
        online: false,
        error: 'Casa de marcat Tremol nu este disponibilă'
      };
    }
  }

  async cancelReceipt(receiptNumber: string): Promise<CancelResult> {
    try {
      const response = await axios.post(
        `${this.config.url}/api/receipts/${receiptNumber}/cancel`,
        {
          store_id: this.config.storeId
        },
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`,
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
        error: error.response?.data?.message || 'Eroare la anularea bonului Tremol'
      };
    }
  }

  // NOUĂ FUNCȚIONALITATE POS pentru Tremol
  async activatePOS(amount: number, transactionType: 'sale' | 'refund' = 'sale'): Promise<POSActivationResult> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          success: false,
          error: 'POS Tremol nu este configurat sau activat'
        };
      }

      // Format specific pentru Tremol POS
      const posData = {
        store_id: this.config.storeId,
        amount: amount,
        transaction_type: transactionType,
        currency: 'BGN', // Tremol este bulgăresc, dar poate fi configurat
        terminal_id: this.config.storeId,
        timestamp: new Date().toISOString()
      };

      const response = await axios.post(
        `${this.config.url}/api/pos/activate`,
        posData,
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey || this.config.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 35000
        }
      );

      if (response.data.success) {
        return {
          success: true,
          transactionId: response.data.transaction_id,
          amount: amount,
          message: response.data.message || 'POS Tremol activat cu succes'
        };
      } else {
        return {
          success: false,
          error: response.data.error || 'Eroare la activarea POS Tremol'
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
          error: 'POS Tremol nu este configurat'
        };
      }

      const response = await axios.get(
        `${this.config.url}/api/pos/status`,
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey || this.config.apiKey}`
          },
          timeout: 5000
        }
      );

      return {
        available: response.data.online || false,
        connected: response.data.connected || false
      };
    } catch (error) {
      return {
        available: false,
        connected: false,
        error: 'Nu s-a putut verifica statusul POS Tremol'
      };
    }
  }

  async cancelPOSTransaction(transactionId: string): Promise<CancelResult> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          success: false,
          error: 'POS Tremol nu este configurat sau activat'
        };
      }

      const response = await axios.post(
        `${this.config.url}/api/pos/cancel`,
        {
          transaction_id: transactionId,
          store_id: this.config.storeId
        },
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey || this.config.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 15000
        }
      );

      return {
        success: response.data.success,
        error: response.data.error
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
      return 'Nu s-a putut conecta la casa de marcat/POS Tremol';
    } else if (error.response) {
      return `Eroare Tremol: ${error.response.data?.message || error.response.statusText}`;
    } else {
      return 'Eroare de comunicare cu casa de marcat/POS Tremol';
    }
  }

  // FUNCȚIONALITATE RAPOARTE X ȘI Z
  async generateReportX(): Promise<ReportResult> {
    try {
      console.log('🔄 Generare Raport X prin Tremol...');
      
      const response = await axios.post(
        `${this.config.url}/api/reports/x`,
        {
          device_id: this.config.storeId,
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
      console.log('🔄 Generare Raport Z prin Tremol...');
      
      const response = await axios.post(
        `${this.config.url}/api/reports/z`,
        {
          device_id: this.config.storeId,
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
