import axios from 'axios';
import { CashRegisterDriver, CashRegisterConfig, FiscalReceiptData, ReceiptResult, StatusResult, CancelResult, POSActivationResult, POSStatus, ReportResult } from './types';

export class DatecsDriver implements CashRegisterDriver {
  private config: CashRegisterConfig;

  constructor(config: CashRegisterConfig) {
    this.config = config;
  }

  async issueReceipt(data: FiscalReceiptData): Promise<ReceiptResult> {
    try {
      // Format specific pentru Datecs FiscalNet
      const receiptData = {
        store_id: this.config.storeId,
        items: data.items.map(item => ({
          name: item.name,
          quantity: item.quantity,
          unit_price: item.price,
          vat_rate: item.vat,
          total_price: item.quantity * item.price
        })),
        total_amount: data.totalAmount,
        payment_method: data.paymentMethod,
        cash_amount: data.cashAmount || 0,
        card_amount: data.cardAmount || 0,
        client_info: {
          name: data.clientName || '',
          phone: data.clientPhone || '',
          email: data.clientEmail || ''
        },
        timestamp: new Date().toISOString()
      };

      const response = await axios.post(
        `${this.config.url}/api/fiscal-receipt`,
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
          error: response.data.error || 'Eroare la emiterea bonului Datecs'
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
        online: response.data.status === 'online'
      };
    } catch (error) {
      return {
        online: false,
        error: 'Casa de marcat Datecs nu este disponibilă'
      };
    }
  }

  async cancelReceipt(receiptNumber: string): Promise<CancelResult> {
    try {
      const response = await axios.post(
        `${this.config.url}/api/fiscal-receipt/cancel`,
        {
          receipt_number: receiptNumber,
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
        error: error.response?.data?.message || 'Eroare la anularea bonului Datecs'
      };
    }
  }

  // NOUĂ FUNCȚIONALITATE POS pentru Datecs
  async activatePOS(amount: number, transactionType: 'sale' | 'refund' = 'sale'): Promise<POSActivationResult> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          success: false,
          error: 'POS Datecs nu este configurat sau activat'
        };
      }

      // Format specific pentru Datecs POS
      const posData = {
        terminal_id: this.config.storeId || this.config.storeId,
        amount: Math.round(amount * 100), // Datecs lucrează cu sume în bani (cenți)
        transaction_type: transactionType,
        currency: 'RON',
        timestamp: new Date().toISOString()
      };

      const response = await axios.post(
        `${this.config.url}/api/datecs/pos/activate`,
        posData,
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey || this.config.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 45000 // Timeout mai mare pentru Datecs POS
        }
      );

      if (response.data.success) {
        return {
          success: true,
          transactionId: response.data.transaction_id || response.data.reference,
          amount: amount,
          message: response.data.message || 'POS Datecs activat cu succes'
        };
      } else {
        return {
          success: false,
          error: response.data.error || 'Eroare la activarea POS Datecs'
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
          error: 'POS Datecs nu este configurat'
        };
      }

      const response = await axios.get(
        `${this.config.url}/api/datecs/pos/status`,
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey || this.config.apiKey}`
          },
          timeout: 5000
        }
      );

      return {
        available: response.data.available !== false,
        connected: response.data.connected !== false
      };
    } catch (error) {
      return {
        available: false,
        connected: false,
        error: 'Nu s-a putut verifica statusul POS Datecs'
      };
    }
  }

  async cancelPOSTransaction(transactionId: string): Promise<CancelResult> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          success: false,
          error: 'POS Datecs nu este configurat sau activat'
        };
      }

      const response = await axios.post(
        `${this.config.url}/api/datecs/pos/cancel`,
        {
          transaction_id: transactionId,
          terminal_id: this.config.storeId || this.config.storeId
        },
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey || this.config.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 20000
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
      return 'Nu s-a putut conecta la casa de marcat/POS Datecs';
    } else if (error.response) {
      return `Eroare Datecs: ${error.response.data?.message || error.response.statusText}`;
    } else {
      return 'Eroare de comunicare cu casa de marcat/POS Datecs';
    }
  }

  // FUNCȚIONALITATE RAPOARTE X ȘI Z
  async generateReportX(): Promise<ReportResult> {
    try {
      console.log('🔄 Generare Raport X prin Datecs...');
      
      const response = await axios.post(
        `${this.config.url}/api/reports/x`,
        {
          store_id: this.config.storeId,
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
      console.log('🔄 Generare Raport Z prin Datecs...');
      
      const response = await axios.post(
        `${this.config.url}/api/reports/z`,
        {
          store_id: this.config.storeId,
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
