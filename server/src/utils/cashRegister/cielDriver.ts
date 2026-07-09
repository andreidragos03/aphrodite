import axios from 'axios';
import { CashRegisterDriver, CashRegisterConfig, FiscalReceiptData, ReceiptResult, StatusResult, CancelResult, POSActivationResult, POSStatus, ReportResult } from './types';

export class CielDriver implements CashRegisterDriver {
  private config: CashRegisterConfig;

  constructor(config: CashRegisterConfig) {
    this.config = config;
  }

  async issueReceipt(data: FiscalReceiptData): Promise<ReceiptResult> {
    try {
      // Format specific pentru CIEL API
      const receiptData = {
        location_id: this.config.storeId,
        items: data.items.map(item => ({
          product_name: item.name,
          quantity: item.quantity,
          unit_price: item.price,
          vat_percentage: item.vat,
          total_price: item.quantity * item.price
        })),
        total_amount: data.totalAmount,
        payment_type: data.paymentMethod,
        cash_amount: data.cashAmount || 0,
        card_amount: data.cardAmount || 0,
        customer: {
          name: data.clientName || '',
          phone: data.clientPhone || '',
          email: data.clientEmail || ''
        },
        issued_at: new Date().toISOString()
      };

      const response = await axios.post(
        `${this.config.url}/api/v1/receipts`,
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
          receiptNumber: response.data.receipt_number
        };
      } else {
        return {
          success: false,
          error: response.data.message || 'Eroare la emiterea bonului CIEL'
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
        `${this.config.url}/api/v1/status`,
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
        error: 'Casa de marcat CIEL nu este disponibilă'
      };
    }
  }

  async cancelReceipt(receiptNumber: string): Promise<CancelResult> {
    try {
      const response = await axios.post(
        `${this.config.url}/api/v1/receipts/${receiptNumber}/cancel`,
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
        error: error.response?.data?.message || 'Eroare la anularea bonului CIEL'
      };
    }
  }

  // NOUĂ FUNCȚIONALITATE POS pentru CIEL
  async activatePOS(amount: number, transactionType: 'sale' | 'refund' = 'sale'): Promise<POSActivationResult> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          success: false,
          error: 'POS CIEL nu este configurat sau activat'
        };
      }

      // Format specific pentru CIEL POS
      const posData = {
        location_id: this.config.storeId,
        amount: amount,
        transaction_type: transactionType,
        currency: 'RON',
        terminal_id: this.config.storeId,
        timestamp: new Date().toISOString()
      };

      const response = await axios.post(
        `${this.config.url}/api/v1/pos/activate`,
        posData,
        {
          headers: {
            'X-API-Key': this.config.apiKey || this.config.apiKey,
            'Content-Type': 'application/json'
          },
          timeout: 40000
        }
      );

      if (response.data.success) {
        return {
          success: true,
          transactionId: response.data.transaction_id,
          amount: amount,
          message: response.data.message || 'POS CIEL activat cu succes'
        };
      } else {
        return {
          success: false,
          error: response.data.message || 'Eroare la activarea POS CIEL'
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
          error: 'POS CIEL nu este configurat'
        };
      }

      const response = await axios.get(
        `${this.config.url}/api/v1/pos/status`,
        {
          headers: {
            'X-API-Key': this.config.apiKey || this.config.apiKey
          },
          timeout: 5000
        }
      );

      return {
        available: response.data.available || false,
        connected: response.data.connected || false
      };
    } catch (error) {
      return {
        available: false,
        connected: false,
        error: 'Nu s-a putut verifica statusul POS CIEL'
      };
    }
  }

  async cancelPOSTransaction(transactionId: string): Promise<CancelResult> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          success: false,
          error: 'POS CIEL nu este configurat sau activat'
        };
      }

      const response = await axios.post(
        `${this.config.url}/api/v1/pos/cancel`,
        {
          transaction_id: transactionId,
          location_id: this.config.storeId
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
      return 'Nu s-a putut conecta la casa de marcat/POS CIEL';
    } else if (error.response) {
      return `Eroare CIEL: ${error.response.data?.message || error.response.statusText}`;
    } else {
      return 'Eroare de comunicare cu casa de marcat/POS CIEL';
    }
  }

  // FUNCȚIONALITATE RAPOARTE X ȘI Z
  async generateReportX(): Promise<ReportResult> {
    try {
      console.log('🔄 Generare Raport X prin CIEL...');
      
      const response = await axios.post(
        `${this.config.url}/api/reports/x`,
        {
          terminal_id: this.config.storeId,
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
      console.log('🔄 Generare Raport Z prin CIEL...');
      
      const response = await axios.post(
        `${this.config.url}/api/reports/z`,
        {
          terminal_id: this.config.storeId,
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
