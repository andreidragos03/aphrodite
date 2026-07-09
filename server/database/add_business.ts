import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

declare const process: {
  env: { [key: string]: string | undefined };
  exit(code?: number): never;
};

console.log('🚀 Script pentru adăugarea unui nou salon în baza de date');

const databaseUrl = process.env.DATABASE_URL_PROD;

if (!databaseUrl) {
  console.error('❌ Eroare: Nu s-a găsit DATABASE_URL_PROD în variabilele de mediu!');
  process.exit(1);
}

console.log(`📊 Baza de date: ${databaseUrl.substring(0, 50)}...`);

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: databaseUrl,
    },
  },
});

const SALON_CONFIG = {
  business: {
    name: "Tinostyle Salon",
    subdomain: "tinostyle",
    subscriptionTypeId: 3,
    notificationTimeAppointment: 60,
    notificationStockProduct: 10
  },
  locations: [
    {
      name: "Sucursala Dristor",
      address: "Str. Râmnicu Vâlcea nr. 4",
      city: "București",
      phone: "0722856957",
      email: "tinostylesalonsrl@gmail.com"
    }
  ],
  adminEmployee: {
    firstName: "Marius",
    lastName: "Lepadat",
    phone: "0723643903",
    email: "mariuslepadat@yahoo.com",
    password: "aphrodite2025$",
    schedule: null
  }
};

async function main() {
  try {
    console.log('\n🏗️  Începe crearea salonului...\n');

    // ===== 1. VERIFICĂRI PRELIMINARE =====
    console.log('\n🔍 Verificare preliminară...');
    
    const existingBusiness = await prisma.business.findUnique({
      where: { subdomain: SALON_CONFIG.business.subdomain }
    });
    
    if (existingBusiness) {
      throw new Error(`❌ Subdomain-ul "${SALON_CONFIG.business.subdomain}" există deja!`);
    }
    
    const existingEmployee = await prisma.employee.findFirst({
      where: {
        OR: [
          { email: SALON_CONFIG.adminEmployee.email },
          { phone: SALON_CONFIG.adminEmployee.phone }
        ]
      }
    });
    
    if (existingEmployee) {
      throw new Error(`❌ Email-ul sau telefonul administratorului există deja în sistem!`);
    }
    
    console.log('✅ Verificări preliminare trecute cu succes');

    // ===== 2. CREAREA BUSINESS-ULUI =====
    console.log('\n🏢 Crearea business-ului...');
    
    const business = await prisma.business.create({
      data: SALON_CONFIG.business
    });
    
    console.log(`✅ Business creat cu ID: ${business.id} (${business.name})`);

    // ===== 3. CREAREA LOCAȚIILOR =====
    console.log('\n📍 Crearea locațiilor...');
    
    const locations: any[] = [];
    for (const locationData of SALON_CONFIG.locations) {
      const location = await prisma.location.create({
        data: {
          name: locationData.name,
          address: locationData.address,
          city: locationData.city,
          email: locationData.email,
          phone: locationData.phone,
          businessId: business.id
        }
      });
      locations.push(location);
      console.log(`✅ Locație creată: ${location.name} (ID: ${location.id})`);
    }

    // ===== 4. CREAREA GRUPURILOR =====
    console.log('\n👥 Crearea grupurilor...');
    
    const groups = await Promise.all([
      prisma.group.create({
        data: { name: "Administratori", businessId: business.id }
      }),
      prisma.group.create({
        data: { name: "Manageri", businessId: business.id }
      }),
      prisma.group.create({
        data: { name: "Recepționiști", businessId: business.id }
      }),
      prisma.group.create({
        data: { name: "Specialiști", businessId: business.id }
      })
    ]);
    
    const [adminGroup, managerGroup, receptionistGroup, specialistGroup] = groups;
    
    console.log('✅ Grupuri create:');
    groups.forEach(group => {
      console.log(`   - ${group.name} (ID: ${group.id})`);
    });

    // ===== 5. ASOCIEREA PERMISIUNILOR LA GRUPURI =====
    console.log('\n🔐 Asocierea permisiunilor...');
    
    const permissions = await prisma.permission.findMany();
    
    if (permissions.length === 0) {
      console.warn('⚠️  Nu există permisiuni în sistem. Asigură-te că ai rulat scriptul principal de inserturi.');
    } else {
      const adminPermissions = permissions.map(permission => ({
        groupId: adminGroup.id,
        permissionId: permission.id
      }));
      
      await prisma.groupPermissions.createMany({
        data: adminPermissions
      });
      
      console.log(`✅ ${adminPermissions.length} permisiuni asociate grupului Administratori`);
    }

    // ===== 6. CREAREA ANGAJATULUI ADMINISTRATOR =====
    console.log('\n👤 Crearea administratorului...');
    
    const adminEmployeeType = await prisma.employeeType.findUnique({
      where: { name: "Administrator" }
    });
    
    if (!adminEmployeeType) {
      throw new Error('❌ Nu s-a găsit tipul de angajat "Administrator". Rulează mai întâi scriptul de inserturi principale.');
    }
    
    const adminEmployee = await prisma.employee.create({
      data: {
        firstName: SALON_CONFIG.adminEmployee.firstName,
        lastName: SALON_CONFIG.adminEmployee.lastName,
        employeeTypeId: adminEmployeeType.id,
        phone: SALON_CONFIG.adminEmployee.phone,
        email: SALON_CONFIG.adminEmployee.email,
        schedule: SALON_CONFIG.adminEmployee.schedule as any,
        isWorking: true,
        locationId: null
      }
    });
    
    console.log(`✅ Angajat administrator creat: ${adminEmployee.firstName} ${adminEmployee.lastName} (ID: ${adminEmployee.id})`);

    // ===== 7. CREAREA USERULUI PENTRU ADMINISTRATOR =====
    console.log('\n🔑 Crearea userului...');
    
    const hashedPassword = await bcrypt.hash(SALON_CONFIG.adminEmployee.password, 10);
    
    const adminUser = await prisma.user.create({
      data: {
        password: hashedPassword,
        employeeId: adminEmployee.id,
        groupId: adminGroup.id
      }
    });
    
    console.log(`✅ User creat pentru administrator (ID: ${adminUser.id})`);

    // ===== 8. REZUMAT FINAL =====
    console.log('\n🎉 SALONUL A FOST CREAT CU SUCCES!\n');
    
    console.log('📋 REZUMAT:');
    console.log(`🏢 Business: ${business.name}`);
    console.log(`🌐 Subdomain: ${business.subdomain}`);
    console.log(`📍 Locații: ${locations.length}`);
    locations.forEach(loc => {
      console.log(`   - ${loc.name} (${loc.city})`);
    });
    console.log(`👥 Grupuri: ${groups.length}`);
    console.log(`👤 Administrator: ${adminEmployee.firstName} ${adminEmployee.lastName}`);
    console.log(`📧 Email admin: ${adminEmployee.email}`);
    console.log(`🔐 Parola admin: ${SALON_CONFIG.adminEmployee.password}`);
    
    console.log('\n📝 URMĂTORII PAȘI:');
    console.log('1. 🌐 Configurează subdomain-ul în DNS/hosting');
    console.log('2. 👥 Adaugă angajați suplimentari prin interfața web');
    console.log('3. 🛍️  Configurează servicii și produse');
    console.log('4. 👥 Adaugă clienți');
    console.log('5. 📅 Configurează programele de lucru');
    console.log('6. 📅 Începe să programezi!');
    
    console.log(`\n🔗 URL-ul salonului: https://${business.subdomain}.domeniu.ro`);
    
  } catch (error) {
    console.error('\n❌ EROARE în timpul creării salonului:');
    console.error(error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

main()
  .catch((error) => {
    console.error('❌ Eroare critică:', error);
    process.exit(1);
  });
