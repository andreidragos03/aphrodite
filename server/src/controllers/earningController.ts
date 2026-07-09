import { Request, Response } from "express";
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";
import { createCashRegisterDriver } from "../utils/cashRegister/cashRegisterDrivers";
import { CashRegisterConfig, FiscalReceiptData } from "../utils/cashRegister/types";

// getEarningTypes eliminat - nu mai avem tipuri de încasări

export const getEarnings = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { locationId } = req.query;
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    const earnings = await prisma.earning.findMany({
      where: {
        locationId: parseInt(locationId as string)  // Filtrare pe locationId
      },
      include: {
        client: true,
        employee: true
      },
      orderBy: [
        {date: 'desc'}
      ]
    });


    res.json(earnings);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getEarningById = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { locationId } = req.query;

  try {
    const prisma = getPrismaClient(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    const earning = await prisma.earning.findFirst({
      where: { 
        id: Number(id),
        locationId: parseInt(locationId as string)
      },
      include: {
        client: true,
        employee: true,
        // earningType eliminat - nu mai avem tipuri
      }
    });

    if (!earning) {
      return res.status(404).json({ message: "Încasarea nu a fost găsită în această locație" });
    }


    res.json(earning);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const addEarning = async (req: Request, res: Response) => {
  const { 
    clientId, 
    employeeId, 
    totalPrice, 
    cash, 
    card, 
    discount,
    locationId,
    servicesSection,
    productsSection,
    items // Array cu produsele/serviciile pentru bonul fiscal
  } = req.body;
  
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }
    
    // Verificăm dacă clientul aparține acestui business
    const client = await prisma.client.findFirst({
      where: { 
        id: clientId,
        businessId: businessId
      }
    });
    
    const employee = await prisma.employee.findFirst({
      where: { 
        id: employeeId,
        OR: [
          { locationId: locationId }, // Angajați normali din locația specifică
          { locationId: null }        // Administratori fără locație specifică
        ]
      }
    });
    
    if (!client) {
      return res.status(404).json({ message: "Client not found in this location" });
    }
    
    if (!employee) {
      return res.status(404).json({ message: "Employee not found in this location" });
    }

    // Creează încasarea cu locationId setat
    const newEarning = await prisma.earning.create({
      data: {
        clientId,
        employeeId,
        totalPrice,
        cash,
        card,
        discount,
        locationId: locationId,  // Setează locationId din request
        servicesSection: servicesSection ? JSON.stringify(servicesSection) : null,
        productsSection: productsSection ? JSON.stringify(productsSection) : null,
        fiscalReceiptIssued: false,  // Inițial false
        fiscalReceiptNumber: null,   // Inițial null
        fiscalReceiptError: null     // Inițial null
      },
    });

    // Încercăm să emitem bonul fiscal automat (dacă este configurată casa de marcat pentru această locație)
    try {
      // Preluăm configurația casei de marcat și POS pentru locația curentă
      const location = await prisma.location.findUnique({
        where: { id: locationId },
        select: {
          cashRegisterEnabled: true,
          cashRegisterProvider: true,
          cashRegisterUrl: true,
          cashRegisterApiKey: true,
          cashRegisterStoreId: true,
          business: {
            select: {
              isVatPayer: true
            }
          }
        }
      });

      if (location && location.cashRegisterEnabled) {
        const locationConfig: CashRegisterConfig = {
          enabled: location.cashRegisterEnabled,
          provider: (location.cashRegisterProvider as any) || 'generic',
          url: location.cashRegisterUrl || '',
          apiKey: location.cashRegisterApiKey || '',
          storeId: location.cashRegisterStoreId || '',
          vatRate: location.business.isVatPayer ? 19.0 : 0
        };
        
        const cashRegisterDriver = createCashRegisterDriver(locationConfig);
        
        // Verificăm dacă casa de marcat este online
        const statusCheck = await cashRegisterDriver.checkStatus();
        
        if (statusCheck.online) {
          // NOUĂ FUNCȚIONALITATE: Activare automată POS pentru plățile cu cardul
          let posTransactionId: string | undefined;
          const paymentMethod = cash > 0 && card > 0 ? 'mixed' : (cash > 0 ? 'cash' : 'card');
          
          // Activăm POS-ul dacă plata include cardul și casa de marcat suportă POS
          if ((paymentMethod === 'card' || paymentMethod === 'mixed') && 
              cashRegisterDriver.activatePOS) {
            
            const cardAmount = paymentMethod === 'card' ? totalPrice : card;
            console.log(`🔄 Activare POS pentru suma: ${cardAmount} lei`);
            
            try {
              const posResult = await cashRegisterDriver.activatePOS(cardAmount, 'sale');
              
              if (posResult.success) {
                posTransactionId = posResult.transactionId;
                console.log(`✅ POS activat cu succes. Transaction ID: ${posTransactionId}`);
                
                // Opțional: Așteptăm confirmarea plății de la POS
                // În implementarea reală, acest pas ar putea fi asincron
                
              } else {
                console.warn(`⚠️ Nu s-a putut activa POS-ul: ${posResult.error}`);
                // Continuăm cu emiterea bonului fiscal chiar dacă POS-ul nu funcționează
              }
            } catch (posError: any) {
              console.error('❌ Eroare la activarea POS:', posError);
              // Continuăm cu emiterea bonului fiscal
            }
          }

          // Pregătim datele pentru bonul fiscal
          const fiscalData: FiscalReceiptData = {
            items: items || [{
              name: "Încasare",
              quantity: 1,
              price: totalPrice,
              vat: locationConfig.vatRate
            }],
            totalAmount: totalPrice,
            paymentMethod: paymentMethod,
            cashAmount: cash,
            cardAmount: card,
            clientName: `${client.firstName} ${client.lastName}`,
            clientPhone: client.phone,
            clientEmail: client.email
          };

          // Emitem bonul fiscal
          const fiscalResult = await cashRegisterDriver.issueReceipt(fiscalData);
          
          if (fiscalResult.success) {
            // Actualizăm încasarea cu numărul bonului fiscal
            await prisma.earning.update({
              where: { id: newEarning.id },
              data: {
                fiscalReceiptIssued: true,
                fiscalReceiptNumber: fiscalResult.receiptNumber,
                fiscalReceiptError: null
              }
            });
            
            console.log(`✅ Bon fiscal emis cu succes: ${fiscalResult.receiptNumber}`);
          } else {
            // Salvăm eroarea în baza de date
            await prisma.earning.update({
              where: { id: newEarning.id },
              data: {
                fiscalReceiptIssued: false,
                fiscalReceiptError: fiscalResult.error
              }
            });
            
            console.warn(`⚠️ Nu s-a putut emite bonul fiscal: ${fiscalResult.error}`);
          }
        } else {
          // Casa de marcat nu este online
          await prisma.earning.update({
            where: { id: newEarning.id },
            data: {
              fiscalReceiptIssued: false,
              fiscalReceiptError: "Casa de marcat nu este disponibilă"
            }
          });
          
          console.warn('⚠️ Casa de marcat nu este disponibilă');
        }
      }
    } catch (fiscalError: any) {
      // Salvăm eroarea fiscală în baza de date dar nu întrerupem procesul
      await prisma.earning.update({
        where: { id: newEarning.id },
        data: {
          fiscalReceiptIssued: false,
          fiscalReceiptError: fiscalError.message || 'Eroare necunoscută la emiterea bonului fiscal'
        }
      });
      
      console.error('❌ Eroare la emiterea bonului fiscal:', fiscalError);
    }

    // Returnăm încasarea actualizată
    const updatedEarning = await prisma.earning.findUnique({
      where: { id: newEarning.id },
      include: {
        // earningType eliminat - nu mai avem tipuri,
        client: true,
        employee: true,
        location: true
      }
    });

    res.status(201).json(updatedEarning);
  } catch (error) {
    console.error('Eroare la crearea încasării:', error);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

// Endpoint pentru reemiterea bonului fiscal pentru o încasare existentă
export const reissueFiscalReceipt = async (req: Request, res: Response) => {
  const { id } = req.params;
  
  try {
    const prisma = getPrismaClient(req);
    
    // Găsim încasarea
    const earning = await prisma.earning.findUnique({
      where: { id: parseInt(id) },
      include: {
        client: true,
        employee: true,
        location: {
          include: {
            business: {
              select: {
                isVatPayer: true
              }
            }
          }
        },
        // earningType eliminat - nu mai avem tipuri
      }
    });
    
    if (!earning) {
      return res.status(404).json({ message: "Încasarea nu a fost găsită" });
    }
    
    if (earning.fiscalReceiptIssued) {
      return res.status(400).json({ 
        message: "Bonul fiscal a fost deja emis pentru această încasare",
        receiptNumber: earning.fiscalReceiptNumber
      });
    }
    
    // Verificăm configurația casei de marcat pentru această locație
    if (!earning.location.cashRegisterEnabled) {
      return res.status(400).json({ 
        message: "Casa de marcat nu este activată pentru această locație" 
      });
    }

    const locationConfig: CashRegisterConfig = {
      enabled: earning.location.cashRegisterEnabled,
      provider: (earning.location.cashRegisterProvider as any) || 'generic',
      url: earning.location.cashRegisterUrl || '',
      apiKey: earning.location.cashRegisterApiKey || '',
      storeId: earning.location.cashRegisterStoreId || '',
      vatRate: earning.location.business.isVatPayer ? 19.0 : 0
    };
    
    const cashRegisterDriver = createCashRegisterDriver(locationConfig);
    
    // Verificăm starea casei de marcat
    const statusCheck = await cashRegisterDriver.checkStatus();
    
    if (!statusCheck.online) {
      return res.status(503).json({ 
        message: "Casa de marcat nu este disponibilă",
        error: statusCheck.error
      });
    }
    
    // Pregătim datele pentru bonul fiscal
    const fiscalData: FiscalReceiptData = {
      items: [{
        name: "Încasare",
        quantity: 1,
        price: earning.totalPrice,
        vat: locationConfig.vatRate
      }],
      totalAmount: earning.totalPrice,
      paymentMethod: earning.cash > 0 && earning.card > 0 ? 'mixed' : (earning.cash > 0 ? 'cash' : 'card'),
      cashAmount: earning.cash,
      cardAmount: earning.card,
      clientName: `${earning.client.firstName} ${earning.client.lastName}`,
      clientPhone: earning.client.phone,
      clientEmail: earning.client.email
    };
    
    // Emitem bonul fiscal
    const fiscalResult = await cashRegisterDriver.issueReceipt(fiscalData);
    
    if (fiscalResult.success) {
      // Actualizăm încasarea
      const updatedEarning = await prisma.earning.update({
        where: { id: earning.id },
        data: {
          fiscalReceiptIssued: true,
          fiscalReceiptNumber: fiscalResult.receiptNumber,
          fiscalReceiptError: null
        },
        include: {
          // earningType eliminat - nu mai avem tipuri,
          client: true,
          employee: true,
          location: true
        }
      });
      
      res.json({
        success: true,
        message: "Bonul fiscal a fost emis cu succes",
        receiptNumber: fiscalResult.receiptNumber,
        earning: updatedEarning
      });
    } else {
      // Salvăm eroarea
      await prisma.earning.update({
        where: { id: earning.id },
        data: {
          fiscalReceiptError: fiscalResult.error
        }
      });
      
      res.status(400).json({
        success: false,
        message: "Nu s-a putut emite bonul fiscal",
        error: fiscalResult.error
      });
    }
    
  } catch (error: any) {
    console.error('Eroare la reemiterea bonului fiscal:', error);
    res.status(500).json({ 
      message: "Eroare internă la reemiterea bonului fiscal",
      error: error.message
    });
  }
};

// Funcția pentru emiterea facturii
export const issueInvoice = async (req: Request, res: Response) => {
  try {
    const { earningId } = req.params;
    const prisma = getPrismaClient(req);

    // Găsim încasarea
    const earning = await prisma.earning.findUnique({
      where: { id: parseInt(earningId) },
      include: {
        client: true,
        employee: true,
        // earningType eliminat - nu mai avem tipuri,
        location: true
      }
    });

    if (!earning) {
      return res.status(404).json({
        success: false,
        message: "Încasarea nu a fost găsită"
      });
    }

    // Verificăm dacă nu s-a emis deja factura
    if (earning.invoiceIssued && earning.invoiceNumber) {
      return res.status(400).json({
        success: false,
        message: "Factura a fost deja emisă",
        invoiceNumber: earning.invoiceNumber
      });
    }

    // Simulăm emiterea facturii (în viitor se poate integra cu un sistem real de facturare)
    const invoiceNumber = `FAC-${earning.location.name.substring(0, 3).toUpperCase()}-${Date.now()}`;
    
    try {
      // Aici ar putea fi integrarea cu un sistem real de facturare
      // Pentru moment, simulăm succesul
      
      const updatedEarning = await prisma.earning.update({
        where: { id: earning.id },
        data: {
          invoiceIssued: true,
          invoiceNumber: invoiceNumber,
          invoiceError: null
        },
        include: {
          client: true,
          employee: true,
          // earningType eliminat - nu mai avem tipuri
        }
      });

      res.json({
        success: true,
        message: "Factura a fost emisă cu succes",
        invoiceNumber: invoiceNumber,
        earning: updatedEarning
      });
      
    } catch (invoiceError: any) {
      // Salvăm eroarea
      await prisma.earning.update({
        where: { id: earning.id },
        data: {
          invoiceError: `Eroare la emiterea facturii: ${invoiceError.message}`
        }
      });
      
      res.status(400).json({
        success: false,
        message: "Nu s-a putut emite factura",
        error: invoiceError.message
      });
    }
    
  } catch (error: any) {
    console.error('Eroare la emiterea facturii:', error);
    res.status(500).json({ 
      message: "Eroare internă la emiterea facturii",
      error: error.message
    });
  }
};

// FUNCȚIONALITATE RAPOARTE X ȘI Z
export const generateReportX = async (req: Request, res: Response) => {
  try {
    const { locationId } = req.query;
    const prisma = getPrismaClient(req);

    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }

    // Verificăm configurația casei de marcat pentru locația curentă
    const location = await prisma.location.findUnique({
      where: { id: parseInt(locationId as string) },
      select: {
        cashRegisterEnabled: true,
        cashRegisterProvider: true,
        cashRegisterUrl: true,
        cashRegisterApiKey: true,
        cashRegisterStoreId: true,
        name: true,
        business: {
          select: {
            isVatPayer: true
          }
        }
      }
    });

    if (!location) {
      return res.status(404).json({ message: "Locația nu a fost găsită" });
    }

    if (!location.cashRegisterEnabled) {
      return res.status(400).json({ 
        message: "Casa de marcat nu este activată pentru această locație",
        details: "Pentru a genera rapoartele X și Z, trebuie să activezi casa de marcat în setările locației."
      });
    }

    // Creează driver-ul pentru casa de marcat
    const locationConfig: CashRegisterConfig = {
      enabled: location.cashRegisterEnabled,
      provider: (location.cashRegisterProvider as any) || '',
      url: location.cashRegisterUrl || '',
      apiKey: location.cashRegisterApiKey || '',
      storeId: location.cashRegisterStoreId || '',
      vatRate: location.business.isVatPayer ? 19.0 : 0
    };
    
    const cashRegisterDriver = createCashRegisterDriver(locationConfig);
    
    // Verificăm dacă casa de marcat este online
    const statusCheck = await cashRegisterDriver.checkStatus();
    
    if (!statusCheck.online) {
      return res.status(400).json({ 
        message: "Casa de marcat nu este disponibilă",
        details: statusCheck.error || "Verifică conexiunea la casa de marcat și încercă din nou."
      });
    }

    // Generăm Raportul X
    const reportResult = await cashRegisterDriver.generateReportX!();
    
    if (reportResult.success) {
      res.json({ 
        success: true, 
        message: reportResult.message,
        reportNumber: reportResult.reportNumber,
        reportData: reportResult.reportData,
        location: location.name
      });
    } else {
      res.status(500).json({ 
        message: "Nu s-a putut genera Raportul X",
        error: reportResult.error
      });
    }
    
  } catch (error: any) {
    console.error('Eroare la generarea Raportului X:', error);
    res.status(500).json({ 
      message: "Eroare la generarea Raportului X",
      error: error.message || 'Eroare necunoscută'
    });
  }
};

export const generateReportZ = async (req: Request, res: Response) => {
  try {
    const { locationId } = req.query;
    const prisma = getPrismaClient(req);

    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }

    // Verificăm configurația casei de marcat pentru locația curentă
    const location = await prisma.location.findUnique({
      where: { id: parseInt(locationId as string) },
      select: {
        cashRegisterEnabled: true,
        cashRegisterProvider: true,
        cashRegisterUrl: true,
        cashRegisterApiKey: true,
        cashRegisterStoreId: true,
        name: true,
        business: {
          select: {
            isVatPayer: true
          }
        }
      }
    });

    if (!location) {
      return res.status(404).json({ message: "Locația nu a fost găsită" });
    }

    if (!location.cashRegisterEnabled) {
      return res.status(400).json({ 
        message: "Casa de marcat nu este activată pentru această locație",
        details: "Pentru a genera rapoartele X și Z, trebuie să activezi casa de marcat în setările locației."
      });
    }

    // Creează driver-ul pentru casa de marcat
    const locationConfig: CashRegisterConfig = {
      enabled: location.cashRegisterEnabled,
      provider: (location.cashRegisterProvider as any) || '',
      url: location.cashRegisterUrl || '',
      apiKey: location.cashRegisterApiKey || '',
      storeId: location.cashRegisterStoreId || '',
      vatRate: location.business.isVatPayer ? 19.0 : 0
    };
    
    const cashRegisterDriver = createCashRegisterDriver(locationConfig);
    
    // Verificăm dacă casa de marcat este online
    const statusCheck = await cashRegisterDriver.checkStatus();
    
    if (!statusCheck.online) {
      return res.status(400).json({ 
        message: "Casa de marcat nu este disponibilă",
        details: "Verifică conexiunea la casa de marcat și încercă din nou."
      });
    }

    // Generăm Raportul Z
    const reportResult = await cashRegisterDriver.generateReportZ!();
    
    if (reportResult.success) {
      console.log(`✅ Raport Z generat cu succes pentru locația ${location.name}:`, reportResult.reportNumber);
      res.json({ 
        success: true, 
        message: reportResult.message,
        reportNumber: reportResult.reportNumber,
        reportData: reportResult.reportData,
        location: location.name
      });
    } else {
      console.error('❌ Eroare la generarea Raportului Z:', reportResult.error);
      res.status(500).json({ 
        message: "Nu s-a putut genera Raportul Z",
        error: reportResult.error
      });
    }
    
  } catch (error: any) {
    console.error('❌ Eroare la generarea Raportului Z:', error);
    res.status(500).json({ 
      message: "Eroare la generarea Raportului Z",
      error: error.message || 'Eroare necunoscută'
    });
  }
}; 