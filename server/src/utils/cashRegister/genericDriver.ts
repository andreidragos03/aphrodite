import axios from 'axios';
import { CashRegisterDriver, CashRegisterConfig, FiscalReceiptData, ReceiptResult, StatusResult, CancelResult, POSActivationResult, POSStatus } from './types';

export class GenericDriver implements CashRegisterDriver {
  private config: CashRegisterConfig;

  constructor(config: CashRegisterConfig) {
    this.config = config;
  }

  async issueReceipt(data: FiscalReceiptData): Promise<ReceiptResult> {
    try {
      // Format generic pentru API-uri necunoscute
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
          error: response.data.error || 'Eroare la emiterea bonului fiscal'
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
        error: 'Casa de marcat nu este disponibilă'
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
        error: error.response?.data?.message || 'Eroare la anularea bonului fiscal'
      };
    }
  }

  // NOUĂ FUNCȚIONALITATE POS
  async activatePOS(amount: number, transactionType: 'sale' | 'refund' = 'sale'): Promise<POSActivationResult> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          success: false,
          error: 'Casa de marcat nu este configurată (necesară pentru POS)'
        };
      }

      const posData = {
        terminal_id: this.config.storeId,
        amount: amount,
        transaction_type: transactionType,
        timestamp: new Date().toISOString()
      };

      // Folosim același URL și API key ca pentru casa de marcat, dar endpoint POS
      const response = await axios.post(
        `${this.config.url}/api/pos/activate`,
        posData,
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`,
            'Content-Type': 'application/json'
          },
          timeout: 30000 // Timeout mai mare pentru tranzacțiile POS
        }
      );

      if (response.data.success) {
        return {
          success: true,
          transactionId: response.data.transaction_id,
          amount: amount,
          message: response.data.message || 'POS activat cu succes'
        };
      } else {
        return {
          success: false,
          error: response.data.error || 'Eroare la activarea POS'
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
          error: 'Casa de marcat nu este configurată'
        };
      }

      const response = await axios.get(
        `${this.config.url}/api/pos/status`,
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`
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
        error: 'Nu s-a putut verifica statusul POS'
      };
    }
  }

  async cancelPOSTransaction(transactionId: string): Promise<CancelResult> {
    try {
      if (!this.config.enabled || !this.config.url) {
        return {
          success: false,
          error: 'Casa de marcat nu este configurată'
        };
      }

      const response = await axios.post(
        `${this.config.url}/api/pos/cancel`,
        {
          transaction_id: transactionId,
          terminal_id: this.config.storeId
        },
        {
          headers: {
            'Authorization': `Bearer ${this.config.apiKey}`,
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
      return 'Nu s-a putut conecta la casa de marcat/POS';
    } else if (error.response) {
      return `Eroare casa de marcat/POS: ${error.response.data?.message || error.response.statusText}`;
    } else {
      return 'Eroare de comunicare cu casa de marcat/POS';
    }
  }
}
