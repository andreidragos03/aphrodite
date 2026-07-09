import nodemailer from "nodemailer";
import axios from 'axios';
import { getPrismaClient } from './prismaClient';

const prisma = getPrismaClient();

// ============================================================================
// INTERFACES & TYPES
// ============================================================================

export interface NotificationSettings {
  smsConfirmationEnabled: boolean;
  smsUpdateEnabled: boolean;
  smsReminderEnabled: boolean;
  smsCompletionEnabled: boolean;
  smsCancellationEnabled: boolean;
  emailConfirmationEnabled: boolean;
  emailUpdateEnabled: boolean;
  emailReminderEnabled: boolean;
  emailCompletionEnabled: boolean;
  emailCancellationEnabled: boolean;
}

interface AppointmentSMSData {
  clientPhone: string;
  clientName: string;
  appointmentDate: Date;
  serviceName: string;
  employeeName: string;
  duration: number;
  businessName?: string;
  businessId: number;
  locationId: number;
  notificationTime?: number;
}

interface AppointmentEmailData {
  clientEmail: string;
  clientName: string;
  appointmentDate: Date;
  serviceName: string;
  employeeName: string;
  price: number;
  duration: number;
  businessName?: string;
  businessId: number;
  locationId: number;
  notificationTime?: number;
}

interface SMSResponse {
  success: boolean;
  messageId?: string;
  error?: string;
}

// ============================================================================
// NOTIFICATION SETTINGS
// ============================================================================

/**
 * Obține setările de notificări pentru un business
 */
export const getNotificationSettings = async (businessId: number): Promise<NotificationSettings | null> => {
  try {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      select: {
        smsConfirmationEnabled: true,
        smsUpdateEnabled: true,
        smsReminderEnabled: true,
        smsCompletionEnabled: true,
        smsCancellationEnabled: true,
        emailConfirmationEnabled: true,
        emailUpdateEnabled: true,
        emailReminderEnabled: true,
        emailCompletionEnabled: true,
        emailCancellationEnabled: true
      }
    });

    if (!business) {
      return null;
    }

    return business;
  } catch (error) {
    console.error('Eroare la obținerea setărilor de notificări:', error);
    return null;
  }
};

/**
 * Verifică dacă notificările SMS pentru confirmare sunt activate
 */
export const shouldSendConfirmationSMS = async (businessId: number): Promise<boolean> => {
  const settings = await getNotificationSettings(businessId);
  return settings?.smsConfirmationEnabled || false;
};

/**
 * Verifică dacă notificările Email pentru confirmare sunt activate
 */
export const shouldSendConfirmationEmail = async (businessId: number): Promise<boolean> => {
  const settings = await getNotificationSettings(businessId);
  return settings?.emailConfirmationEnabled || false;
};

/**
 * Verifică dacă notificările SMS pentru editare sunt activate
 */
export const shouldSendUpdateSMS = async (businessId: number): Promise<boolean> => {
  const settings = await getNotificationSettings(businessId);
  return settings?.smsUpdateEnabled || false;
};

/**
 * Verifică dacă notificările Email pentru editare sunt activate
 */
export const shouldSendUpdateEmail = async (businessId: number): Promise<boolean> => {
  const settings = await getNotificationSettings(businessId);
  return settings?.emailUpdateEnabled || false;
};

/**
 * Verifică dacă notificările SMS pentru reminder sunt activate
 */
export const shouldSendReminderSMS = async (businessId: number): Promise<boolean> => {
  const settings = await getNotificationSettings(businessId);
  return settings?.smsReminderEnabled || false;
};

/**
 * Verifică dacă notificările Email pentru reminder sunt activate
 */
export const shouldSendReminderEmail = async (businessId: number): Promise<boolean> => {
  const settings = await getNotificationSettings(businessId);
  return settings?.emailReminderEnabled || false;
};

/**
 * Verifică dacă notificările SMS pentru finalizare sunt activate
 */
export const shouldSendCompletionSMS = async (businessId: number): Promise<boolean> => {
  const settings = await getNotificationSettings(businessId);
  return settings?.smsCompletionEnabled || false;
};

/**
 * Verifică dacă notificările Email pentru finalizare sunt activate
 */
export const shouldSendCompletionEmail = async (businessId: number): Promise<boolean> => {
  const settings = await getNotificationSettings(businessId);
  return settings?.emailCompletionEnabled || false;
};

/**
 * Verifică dacă notificările SMS pentru anulare sunt activate
 */
export const shouldSendCancellationSMS = async (businessId: number): Promise<boolean> => {
  const settings = await getNotificationSettings(businessId);
  return settings?.smsCancellationEnabled || false;
};

/**
 * Verifică dacă notificările Email pentru anulare sunt activate
 */
export const shouldSendCancellationEmail = async (businessId: number): Promise<boolean> => {
  const settings = await getNotificationSettings(businessId);
  return settings?.emailCancellationEnabled || false;
};

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

// Funcție pentru logarea SMS-urilor trimise
const logSmsUsage = async (
  businessId: number,
  smsType: string,
  clientPhone: string,
  appointmentId: number | null,
  messageLength: number,
  success: boolean,
  errorMessage?: string
) => {
  try {
    const now = new Date();
    const cost = 0.25; // 0.25 lei per SMS (0.05 euro) - poate fi configurabil
    
    await prisma.smsUsage.create({
      data: {
        businessId,
        smsType,
        clientPhone,
        appointmentId,
        messageLength,
        success,
        errorMessage,
        cost,
        year: now.getFullYear(),
        month: now.getMonth() + 1,
        day: now.getDate()
      }
    });
  } catch (error) {
    console.error('Eroare la logarea SMS-ului:', error);
  }
};

// Funcție pentru formatarea datei pentru SMS-uri (fără diacritice)
export const formatAppointmentDateForSMS = (date: Date): string => {
  const formattedDate = date.toLocaleDateString('ro-RO', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Bucharest'
  });
  
  // Înlocuiește diacriticele pentru compatibilitate SMS
  return formattedDate
    .replace(/ă/g, 'a')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i')
    .replace(/ș/g, 's')
    .replace(/ț/g, 't')
    .replace(/Ă/g, 'A')
    .replace(/Â/g, 'A')
    .replace(/Î/g, 'I')
    .replace(/Ș/g, 'S')
    .replace(/Ț/g, 'T');
};

// Funcție helper pentru formatarea datei cu timezone-ul României
export const formatAppointmentDate = (date: Date): string => {
  return date.toLocaleString('ro-RO', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Bucharest'
  });
};

// Funcție helper pentru a genera textul potrivit pentru timpul de notificare
export const getNotificationTimeText = (minutes: number): string => {
  if (minutes <= 1) {
    return "1 minut";
  } else if (minutes < 60) {
    return `${minutes} minute`;
  } else if (minutes === 60) {
    return "1 oră";
  } else if (minutes < 120) {
    return `${minutes} minute`;
  } else if (minutes % 60 === 0) {
    const hours = Math.floor(minutes / 60);
    return hours === 1 ? "1 oră" : `${hours} ore`;
  } else {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return `${hours} ${hours === 1 ? 'oră' : 'ore'} și ${remainingMinutes} minute`;
  }
};

// Funcție pentru formatarea timpului de notificare pentru SMS
const getNotificationTimeTextSMS = (notificationTime: number): string => {
  if (notificationTime >= 60) {
    const hours = Math.floor(notificationTime / 60);
    return hours === 1 ? '1 ora' : `${hours} ore`;
  }
  return `${notificationTime} minute`;
};

// ============================================================================
// SMS FUNCTIONS
// ============================================================================

// Funcție pentru trimiterea SMS prin smslink.ro
const sendSMSViaSMSLink = async (phoneNumber: string, message: string): Promise<SMSResponse> => {
  try {
    // Verifică dacă avem credențialele necesare
    const connectionId = process.env.SMSLINK_CONNECTION_ID;
    const password = process.env.SMSLINK_PASSWORD;
    
    if (!connectionId || !password) {
      console.error('Credențiale smslink.ro lipsă - SMS nu va fi trimis');
      return {
        success: false,
        error: 'Credențiale smslink.ro lipsă - configurează SMSLINK_CONNECTION_ID și SMSLINK_PASSWORD în .env'
      };
    }

    // Endpoint-ul pentru smslink.ro
    const smsLinkUrl = 'https://www.smslink.ro/sms/gateway/communicate/index.php';
    
    // Parametrii pentru cererea HTTP
    const params = new URLSearchParams({
      connection_id: connectionId,
      password: password,
      to: phoneNumber,
      message: message,
      from: 'Aphrodite', // Numele expeditorului (poate fi personalizat)
      dlr: '1' // Delivery report
    });

    // Trimite cererea HTTP POST către smslink.ro
    const response = await axios.post(smsLinkUrl, params, {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      timeout: 10000 // 10 secunde timeout
    });

    // Verifică răspunsul - smslink.ro returnează text, nu JSON
    const responseText = response.data;
    
    if (typeof responseText === 'string' && responseText.startsWith('MESSAGE;1;')) {
      // Succces - extrage message ID din răspuns
      const parts = responseText.split(';');
      const messageId = parts.length > 3 ? parts[3].split(',')[0] : 'unknown';
      
      return {
        success: true,
        messageId: messageId
      };
    } else if (typeof responseText === 'string' && responseText.startsWith('ERROR;')) {
      // Eroare - extrage mesajul de eroare
      const parts = responseText.split(';');
      const errorMessage = parts.length > 2 ? parts[2] : responseText;
      throw new Error(errorMessage);
    } else {
      // Răspuns neașteptat
      throw new Error(`Răspuns neașteptat de la smslink.ro: ${responseText}`);
    }

  } catch (error) {
    return {
      success: false,
      error: `Eroare smslink.ro: ${error instanceof Error ? error.message : 'Eroare necunoscută'}`
    };
  }
};

// SMS pentru confirmare programare
export const sendAppointmentConfirmationSMS = async (smsData: AppointmentSMSData) => {
  try {
    // Obține informațiile locației și business-ului din baza de date
    const location = await prisma.location.findUnique({
      where: { id: smsData.locationId },
      include: {
        business: true
      }
    });
    
    const businessName = location?.business.name;
    
    if (!businessName) {
      return;
    }

    const formattedDate = formatAppointmentDateForSMS(smsData.appointmentDate);

    // Creează mesajul SMS pentru confirmare (max 160 caractere)
    const message = `Confirmare: ${smsData.serviceName} cu ${smsData.employeeName}, ${formattedDate}. ${businessName}`;

    // Trimite SMS prin smslink.ro
    const smsResult = await sendSMSViaSMSLink(smsData.clientPhone, message);
    
    // Loghează utilizarea SMS-ului
    await logSmsUsage(
      smsData.businessId,
      'confirmation',
      smsData.clientPhone,
      null, // appointmentId nu este disponibil în această structură
      message.length,
      smsResult.success,
      smsResult.error
    );
    
    return smsResult;
    
  } catch (error) {
    return {
      success: false,
      error: `Eroare SMS confirmare: ${error instanceof Error ? error.message : 'Eroare necunoscută'}`
    };
  }
};

// SMS pentru amintire programare
export const sendAppointmentReminderSMS = async (smsData: AppointmentSMSData) => {
  try {
    // Obține informațiile locației și business-ului din baza de date
    const location = await prisma.location.findUnique({
      where: { id: smsData.locationId },
      include: {
        business: true
      }
    });
    
    const businessName = location?.business.name;
    
    if (!businessName) {
      return;
    }

    const formattedDate = formatAppointmentDateForSMS(smsData.appointmentDate);
    
    // Obține timpul de notificare setat pentru business
    const business = await prisma.business.findUnique({
      where: { id: smsData.businessId }
    });
    const notificationTime = business?.notificationTimeAppointment || 60; // default 60 minute
    const notificationTimeText = getNotificationTimeTextSMS(notificationTime);

    // Creează mesajul SMS pentru amintire (max 160 caractere)
    const message = `Reminder: ${smsData.serviceName} cu ${smsData.employeeName} in ${notificationTimeText}, ${formattedDate}. ${businessName}`;

    // Trimite SMS prin smslink.ro
    const smsResult = await sendSMSViaSMSLink(smsData.clientPhone, message);
    
    // Loghează utilizarea SMS-ului
    await logSmsUsage(
      smsData.businessId,
      'reminder',
      smsData.clientPhone,
      null,
      message.length,
      smsResult.success,
      smsResult.error
    );
    
    return smsResult;
    
  } catch (error) {
    return {
      success: false,
      error: `Eroare SMS reminder: ${error instanceof Error ? error.message : 'Eroare necunoscută'}`
    };
  }
};

// SMS pentru actualizare programare
export const sendAppointmentUpdateSMS = async (smsData: AppointmentSMSData) => {
  try {
    // Obține informațiile locației și business-ului din baza de date
    const location = await prisma.location.findUnique({
      where: { id: smsData.locationId },
      include: {
        business: true
      }
    });
    
    const businessName = location?.business.name;
    
    if (!businessName) {
      return;
    }

    const formattedDate = formatAppointmentDateForSMS(smsData.appointmentDate);

    // Creează mesajul SMS pentru actualizare (max 160 caractere)
    const message = `Actualizare: ${smsData.serviceName} cu ${smsData.employeeName}, ${formattedDate}. ${businessName}`;

    // Trimite SMS prin smslink.ro
    const smsResult = await sendSMSViaSMSLink(smsData.clientPhone, message);
    
    // Loghează utilizarea SMS-ului
    await logSmsUsage(
      smsData.businessId,
      'update',
      smsData.clientPhone,
      null,
      message.length,
      smsResult.success,
      smsResult.error
    );
    
    return smsResult;
    
  } catch (error) {
    return {
      success: false,
      error: `Eroare SMS actualizare: ${error instanceof Error ? error.message : 'Eroare necunoscută'}`
    };
  }
};

// SMS pentru anulare programare
export const sendAppointmentCancellationSMS = async (smsData: AppointmentSMSData) => {
  try {
    // Obține informațiile locației și business-ului din baza de date
    const location = await prisma.location.findUnique({
      where: { id: smsData.locationId },
      include: {
        business: true
      }
    });
    
    const businessName = location?.business.name;
    
    if (!businessName) {
      return;
    }

    const formattedDate = formatAppointmentDateForSMS(smsData.appointmentDate);

    // Creează mesajul SMS pentru anulare (max 160 caractere)
    const message = `Anulare: ${smsData.serviceName} cu ${smsData.employeeName} din ${formattedDate}. ${businessName}`;

    // Trimite SMS prin smslink.ro
    const smsResult = await sendSMSViaSMSLink(smsData.clientPhone, message);
    
    // Loghează utilizarea SMS-ului
    await logSmsUsage(
      smsData.businessId,
      'cancellation',
      smsData.clientPhone,
      null,
      message.length,
      smsResult.success,
      smsResult.error
    );
    
    return smsResult;
    
  } catch (error) {
    return {
      success: false,
      error: `Eroare SMS anulare: ${error instanceof Error ? error.message : 'Eroare necunoscută'}`
    };
  }
};

// SMS pentru finalizare programare
export const sendAppointmentCompletionSMS = async (smsData: AppointmentSMSData) => {
  try {
    // Obține informațiile locației și business-ului din baza de date
    const location = await prisma.location.findUnique({
      where: { id: smsData.locationId },
      include: {
        business: true
      }
    });
    
    const businessName = location?.business.name;
    
    if (!businessName) {
      return;
    }

    const formattedDate = formatAppointmentDateForSMS(smsData.appointmentDate);

    // Creează mesajul SMS pentru finalizare (max 160 caractere)
    const message = `Finalizare: ${smsData.serviceName} cu ${smsData.employeeName}. Multumim! ${businessName}`;

    // Trimite SMS prin smslink.ro
    const smsResult = await sendSMSViaSMSLink(smsData.clientPhone, message);
    
    // Loghează utilizarea SMS-ului
    await logSmsUsage(
      smsData.businessId,
      'completion',
      smsData.clientPhone,
      null,
      message.length,
      smsResult.success,
      smsResult.error
    );
    
    return smsResult;
    
  } catch (error) {
    return {
      success: false,
      error: `Eroare SMS finalizare: ${error instanceof Error ? error.message : 'Eroare necunoscută'}`
    };
  }
};

// ============================================================================
// EMAIL FUNCTIONS
// ============================================================================

// Funcție pentru crearea transporter-ului de email
const createEmailTransporter = () => {
  return nodemailer.createTransporter({
    host: process.env.EMAIL_HOST,
    port: parseInt(process.env.EMAIL_PORT || "587"),
    secure: false, // true pentru portul 465, false pentru portul 587
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
    tls: {
      rejectUnauthorized: false,
    },
    requireTLS: true, // Forțează TLS pentru Gmail
  });
};

// Email pentru confirmare programare
export const sendAppointmentConfirmationEmail = async (emailData: AppointmentEmailData) => {
  try {
    // Obține informațiile locației și business-ului din baza de date
    const location = await prisma.location.findUnique({
      where: { id: emailData.locationId },
      include: {
        business: true
      }
    });
    
    const locationEmail = location?.email;
    const businessName = location?.business.name;
    
    if (!locationEmail || !businessName) {
      return;
    }

    const transporter = createEmailTransporter();
    const formattedDate = formatAppointmentDate(emailData.appointmentDate);

    const mailOptions = {
      from: "office@axd-technologies.com",
      to: emailData.clientEmail,
      replyTo: locationEmail,
      subject: `Confirmare programare - ${businessName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #1a1a66; color: white; padding: 20px; text-align: center;">
            <h1 style="margin: 0;">${businessName}</h1>
            <h2 style="margin: 10px 0 0 0; font-weight: normal;">Confirmare Programare</h2>
          </div>
          
          <div style="padding: 30px; background-color: #f9f9f9;">
            <p style="font-size: 16px; margin-bottom: 20px;">Bună ziua <strong>${emailData.clientName}</strong>,</p>
            
            <p style="font-size: 16px; margin-bottom: 30px;">Programarea dumneavoastră a fost <strong>înregistrată</strong> cu succes!</p>
            
            <div style="background-color: white; padding: 20px; border-radius: 8px; margin-bottom: 20px; border: 2px solid #1a1a66;">
              <h3 style="color: #1a1a66; margin-top: 0;">Detalii programare:</h3>
              
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Data:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${formattedDate}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Servicii:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.serviceName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Specialist:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.employeeName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Durată:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.duration} min.</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Preț:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.price} lei</td>
                </tr>
              </table>
            </div>
            
            <div style="background-color: #e8f4fd; padding: 15px; border-radius: 8px; border-left: 4px solid #1a1a66;">
              <p style="margin: 0 0 10px 0; font-size: 14px; color: #333;">
                <strong>Notă importantă:</strong> În cazul în care nu mai puteți ajunge, vă rugăm să ne anunțați cu cel puțin 24 de ore înainte.
              </p>
              <p style="margin: 0; font-size: 14px; color: #333;">
                <strong>Pentru probleme:</strong><br/>
                Telefon: ${location?.phone}<br/>
                Email: ${location?.email}
              </p>
            </div>
            
            <p style="font-size: 16px; margin-top: 30px;">Vă așteptăm cu drag!</p>
            
            <div style="border-top: 1px solid #ddd; padding-top: 20px; margin-top: 30px; text-align: center; color: #666; font-size: 14px;">
              <p>Acest email a fost trimis automat de sistemul de programări Aphrodite.</p>
            </div>
          </div>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    
  } catch (error) {
    console.error('Eroare la trimiterea email-ului de confirmare:', error);
  }
};

// Email pentru amintire programare
export const sendAppointmentReminderEmail = async (emailData: AppointmentEmailData) => {
  try {
    // Obține informațiile locației și business-ului din baza de date
    const location = await prisma.location.findUnique({
      where: { id: emailData.locationId },
      include: {
        business: true
      }
    });
    
    const locationEmail = location?.email;
    const businessName = location?.business.name;
    
    if (!locationEmail || !businessName) {
      return;
    }

    const transporter = createEmailTransporter();
    const formattedDate = formatAppointmentDate(emailData.appointmentDate);

    // Obține timpul de notificare setat pentru business
    const notificationTime = emailData.notificationTime || 60; // default 60 minute
    const notificationTimeText = getNotificationTimeText(notificationTime);

    const mailOptions = {
      from: "office@axd-technologies.com",
      to: emailData.clientEmail,
      replyTo: locationEmail,
      subject: `Amintire programare - ${businessName} (în ${notificationTimeText})`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #17a2b8; color: white; padding: 20px; text-align: center;">
            <h1 style="margin: 0;">${businessName}</h1>
            <h2 style="margin: 10px 0 0 0; font-weight: normal;">Amintire programare</h2>
          </div>
          
          <div style="padding: 30px; background-color: #f9f9f9;">
            <p style="font-size: 16px; margin-bottom: 20px;">Bună ziua <strong>${emailData.clientName}</strong>,</p>
            
            <p style="font-size: 16px; margin-bottom: 30px;">Vă reamintim că aveți o programare în <strong>aproximativ ${notificationTimeText}</strong>!</p>
            
            <div style="background-color: white; padding: 20px; border-radius: 8px; margin-bottom: 20px; border: 2px solid #17a2b8;">
              <h3 style="color: #17a2b8; margin-top: 0;">Detalii programare:</h3>
              
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Data:</td>
                  <td style="padding: 8px 0; color: #17a2b8; font-weight: bold; font-size: 16px;">${formattedDate}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Servicii:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.serviceName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Specialist:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.employeeName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Durată:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.duration} min.</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Preț:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.price} lei</td>
                </tr>
              </table>
            </div>
            
            <div style="background-color: #d1ecf1; padding: 15px; border-radius: 8px; border-left: 4px solid #17a2b8; margin-bottom: 20px;">
              <p style="margin: 0; font-size: 14px; color: #0c5460;">
                <strong>Sfat:</strong> Vă recomandăm să plecați din timp pentru a ajunge la programare fără grabă.
              </p>
            </div>
            
            <div style="background-color: #fff3cd; padding: 15px; border-radius: 8px; border-left: 4px solid #ffc107; margin-bottom: 20px;">
              <p style="margin: 0 0 10px 0; font-size: 14px; color: #856404;">
                <strong>Atenție:</strong> Dacă nu mai puteți ajunge, vă rugăm să ne contactați cât mai repede posibil.
              </p>
              <p style="margin: 0; font-size: 14px; color: #856404;">
                <strong>Contact:</strong><br/>
                Telefon: ${location?.phone}<br/>
                Email: ${location?.email}
              </p>
            </div>
            
            <p style="font-size: 16px; margin-top: 30px;">Vă așteptăm cu drag!</p>
            
            <div style="border-top: 1px solid #ddd; padding-top: 20px; margin-top: 30px; text-align: center; color: #666; font-size: 14px;">
              <p>Acest email de amintire a fost trimis automat de sistemul de programări Aphrodite.</p>
            </div>
          </div>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    
  } catch (error) {
    console.error('Eroare la trimiterea email-ului de amintire:', error);
  }
};

// Email pentru actualizare programare
export const sendAppointmentUpdateEmail = async (emailData: AppointmentEmailData) => {
  try {
    // Obține informațiile locației și business-ului din baza de date
    const location = await prisma.location.findUnique({
      where: { id: emailData.locationId },
      include: {
        business: true
      }
    });
    
    const locationEmail = location?.email;
    const businessName = location?.business.name;
    
    if (!locationEmail || !businessName) {
      return;
    }

    const transporter = createEmailTransporter();
    const formattedDate = formatAppointmentDate(emailData.appointmentDate);

    const mailOptions = {
      from: "office@axd-technologies.com",
      to: emailData.clientEmail,
      replyTo: locationEmail,
      subject: `Modificare programare - ${businessName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #ff9800; color: white; padding: 20px; text-align: center;">
            <h1 style="margin: 0;">${businessName}</h1>
            <h2 style="margin: 10px 0 0 0; font-weight: normal;">Modificare programare</h2>
          </div>
          
          <div style="padding: 30px; background-color: #f9f9f9;">
            <p style="font-size: 16px; margin-bottom: 20px;">Bună ziua <strong>${emailData.clientName}</strong>,</p>
            
            <p style="font-size: 16px; margin-bottom: 30px;">Programarea dumneavoastră a fost <strong>modificată</strong> cu succes!</p>
            
            <div style="background-color: white; padding: 20px; border-radius: 8px; margin-bottom: 20px; border: 2px solid #ff9800;">
              <h3 style="color: #ff9800; margin-top: 0;">Detalii programare:</h3>
              
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Data:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${formattedDate}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Servicii:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.serviceName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Specialist:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.employeeName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Durată:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.duration} min.</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Preț:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.price} lei</td>
                </tr>
              </table>
            </div>
            
            <div style="background-color: #fff3cd; padding: 15px; border-radius: 8px; border-left: 4px solid #ff9800; margin-bottom: 20px;">
              <p style="margin: 0; font-size: 14px; color: #856404;">
                <strong>Atenție:</strong> Detaliile programării dumneavoastră au fost actualizate. Vă rugăm să verificați noile informații de mai sus.
              </p>
            </div>
            
            <div style="background-color: #e8f4fd; padding: 15px; border-radius: 8px; border-left: 4px solid #1a1a66;">
              <p style="margin: 0 0 10px 0; font-size: 14px; color: #333;">
                <strong>Notă importantă:</strong> În cazul în care nu mai puteți ajunge, vă rugăm să ne anunțați cu cel puțin 24 de ore înainte.
              </p>
              <p style="margin: 0; font-size: 14px; color: #333;">
                <strong>Pentru probleme:</strong><br/>
                Telefon: ${location?.phone}<br/>
                Email: ${location?.email}
              </p>
            </div>
            
            <p style="font-size: 16px; margin-top: 30px;">Vă așteptăm cu drag!</p>
            
            <div style="border-top: 1px solid #ddd; padding-top: 20px; margin-top: 30px; text-align: center; color: #666; font-size: 14px;">
              <p>Acest email a fost trimis automat de sistemul de programări Aphrodite.</p>
            </div>
          </div>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    
  } catch (error) {
    console.error('Eroare la trimiterea email-ului de actualizare:', error);
  }
};

// Email pentru anulare programare
export const sendAppointmentCancellationEmail = async (emailData: AppointmentEmailData) => {
  try {
    // Obține informațiile locației și business-ului din baza de date
    const location = await prisma.location.findUnique({
      where: { id: emailData.locationId },
      include: {
        business: true
      }
    });
    
    const locationEmail = location?.email;
    const businessName = location?.business.name;
    
    if (!locationEmail || !businessName) {
      return;
    }

    const transporter = createEmailTransporter();
    const formattedDate = formatAppointmentDate(emailData.appointmentDate);

    const mailOptions = {
      from: "office@axd-technologies.com",
      to: emailData.clientEmail,
      replyTo: locationEmail,
      subject: `Anulare programare - ${businessName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #dc3545; color: white; padding: 20px; text-align: center;">
            <h1 style="margin: 0;">${businessName}</h1>
            <h2 style="margin: 10px 0 0 0; font-weight: normal;">Anulare programare</h2>
          </div>
          
          <div style="padding: 30px; background-color: #f9f9f9;">
            <p style="font-size: 16px; margin-bottom: 20px;">Bună ziua <strong>${emailData.clientName}</strong>,</p>
            
            <p style="font-size: 16px; margin-bottom: 30px;">Programarea dumneavoastră a fost <strong>anulată</strong> cu succes!</p>
            
            <div style="background-color: white; padding: 20px; border-radius: 8px; margin-bottom: 20px; border: 2px solid #dc3545;">
              <h3 style="color: #dc3545; margin-top: 0;">Detalii programare:</h3>
              
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Data:</td>
                  <td style="padding: 8px 0; color: #666; text-decoration: line-through; font-weight: bold;">${formattedDate}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Servicii:</td>
                  <td style="padding: 8px 0; color: #666; text-decoration: line-through; font-weight: bold;">${emailData.serviceName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Specialist:</td>
                  <td style="padding: 8px 0; color: #666; text-decoration: line-through; font-weight: bold;">${emailData.employeeName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Durată:</td>
                  <td style="padding: 8px 0; color: #666; text-decoration: line-through; font-weight: bold;">${emailData.duration} min.</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Preț:</td>
                  <td style="padding: 8px 0; color: #666; text-decoration: line-through; font-weight: bold;">${emailData.price} lei</td>
                </tr>
              </table>
            </div>
            
            <p style="font-size: 16px; margin-top: 30px;">Sperăm să vă revedem curând!</p>
            
            <div style="border-top: 1px solid #ddd; padding-top: 20px; margin-top: 30px; text-align: center; color: #666; font-size: 14px;">
              <p>Acest email a fost trimis automat de sistemul de programări Aphrodite.</p>
            </div>
          </div>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    
  } catch (error) {
    console.error('Eroare la trimiterea email-ului de anulare:', error);
  }
};

// Email pentru finalizare programare
export const sendAppointmentCompletionEmail = async (emailData: AppointmentEmailData) => {
  try {
    // Obține informațiile locației și business-ului din baza de date
    const location = await prisma.location.findUnique({
      where: { id: emailData.locationId },
      include: {
        business: true
      }
    });
    
    const locationEmail = location?.email;
    const businessName = location?.business.name;
    
    if (!locationEmail || !businessName) {
      return;
    }

    const transporter = createEmailTransporter();
    const formattedDate = formatAppointmentDate(emailData.appointmentDate);

    const mailOptions = {
      from: "office@axd-technologies.com",
      to: emailData.clientEmail,
      replyTo: locationEmail,
      subject: `Finalizare programare - ${businessName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #28a745; color: white; padding: 20px; text-align: center;">
            <h1 style="margin: 0;">${businessName}</h1>
            <h2 style="margin: 10px 0 0 0; font-weight: normal;">Finalizare programare</h2>
          </div>
          
          <div style="padding: 30px; background-color: #f9f9f9;">
            <p style="font-size: 16px; margin-bottom: 20px;">Bună ziua <strong>${emailData.clientName}</strong>,</p>
            
            <p style="font-size: 16px; margin-bottom: 30px;">Programarea dumneavoastră a fost <strong>finalizată</strong> cu succes!</p>
            
            <div style="background-color: white; padding: 20px; border-radius: 8px; margin-bottom: 20px; border: 2px solid #28a745;">
              <h3 style="color: #28a745; margin-top: 0;">Detalii programare:</h3>
              
              <table style="width: 100%; border-collapse: collapse;">
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Data:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${formattedDate}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Servicii:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.serviceName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Specialist:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.employeeName}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Durată:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.duration} min.</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #333;">Preț:</td>
                  <td style="padding: 8px 0; color: #666; font-weight: bold;">${emailData.price} lei</td>
                </tr>
              </table>
            </div>
            
            <p style="font-size: 16px; margin-top: 30px;">Vă mulțumim pentru încrederea acordată și vă așteptăm cu drag pentru următoarele programări!</p>
            
            <div style="border-top: 1px solid #ddd; padding-top: 20px; margin-top: 30px; text-align: center; color: #666; font-size: 14px;">
              <p>Acest email a fost trimis automat de sistemul de programări Aphrodite.</p>
            </div>
          </div>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    
  } catch (error) {
    console.error('Eroare la trimiterea email-ului de finalizare:', error);
  }
};
