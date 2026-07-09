import { Request, Response } from 'express';
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";

export const searchAll = async (req: Request, res: Response) => {
    try {
        const prisma = getPrismaClient(req);
        const businessId = getBusinessId(req);
        const locationId = req.headers['x-location-id'] ? parseInt(req.headers['x-location-id'] as string) : null;
        const query = req.query.q as string;
        const userId = req.query.userId as string;

        if (!query || query.length < 2) {

            return res.status(400).json({ error: 'Termenul de căutare trebuie să aibă cel puțin 2 caractere' });
        }

        // Obținem permisiunile utilizatorului și informațiile despre business (doar din business-ul curent)
        const user = await prisma.user.findFirst({
            where: { 
                id: parseInt(userId),
                employee: {
                    OR: [
                        { location: { businessId: businessId } },  // Angajați cu locație specifică
                        { locationId: null }                       // Administratori fără locație
                    ]
                }
            },
            include: {
                group: {
                    include: {
                        groupPermissions: {
                            include: {
                                permission: true
                            }
                        }
                    }
                },
                employee: {
                    include: {
                        location: {
                            include: {
                                business: {
                                    include: {
                                        subscriptionType: true
                                    }
                                }
                            }
                        }
                    }
                }
            }
        });

        if (!user || !user.group || !user.employee) {

            return res.status(403).json({ error: 'Utilizator sau grup invalid în acest business' });
        }

        // Verificăm permisiunile de vizualizare
        const permissions = user.group.groupPermissions.map(gp => gp.permission.name);
        const hasPermission = (module: string) => permissions.includes(module);

        // Determinăm locația pentru filtrare
        const isAdmin = user.employee.locationId === null;
        const effectiveLocationId = isAdmin 
            ? locationId  // Pentru admin folosim header-ul (selectorul de locație)
            : user.employee.locationId;  // Pentru angajați folosim locația lor

        // Obținem tipul de subscripție pentru verificarea feature-urilor
        const subscriptionTypeId = user.employee.location?.business.subscriptionType.id;

        // Funcție pentru verificarea accesului la features bazate pe subscripție
        const hasFeatureAccess = (feature: string): boolean => {
            switch (feature) {
                case 'expenses':
                    return subscriptionTypeId === 3; // Doar Premium
                case 'earnings':
                    return subscriptionTypeId === 2 || subscriptionTypeId === 3; // Professional sau Premium
                case 'products':
                    return subscriptionTypeId === 2 || subscriptionTypeId === 3; // Professional sau Premium
                default:
                    return true;
            }
        };

        const queryWords = query.trim().split(/\s+/);
        
        // Parametri pentru paginare și performanță
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 50; // Limităm la 50 de rezultate per categorie
        const skip = (page - 1) * limit;

        let searchDate: Date | undefined;
        try {
            const dateFormats = [
                'DD.MM.YYYY',
                'DD-MM-YYYY',
                'DD/MM/YYYY',
                'YYYY-MM-DD',
                'YYYY.MM.DD',
                'YYYY/MM/DD'
            ];
            
            for (const format of dateFormats) {
                const parsedDate = new Date(query.split(/[./-]/).reverse().join('-'));
                if (!isNaN(parsedDate.getTime())) {
                    searchDate = parsedDate;
                    break;
                }
            }
        } catch (e) {
            // Ignorăm erorile de parsare a datei
        }

        // Obținem toate tipurile din tabele (acestea nu depind de business)
        const [
            clientTypes, 
            employeeTypes, 
     
            appointmentStatuses, 
            serviceTypes,
            expenseTypes
        ] = await Promise.all([
            prisma.clientType.findMany(),
            prisma.employeeType.findMany(),

            prisma.appointmentStatus.findMany(),
            // prisma.earningType.findMany(), - eliminat, nu mai avem tipuri
            prisma.serviceType.findMany(),
            prisma.expenseType.findMany()
        ]);

        // În loc să căutăm exact, căutăm tipuri care conțin termenul de căutare
        const matchingClientTypes = clientTypes.filter(type => 
            type.name.toLowerCase().includes(query.toLowerCase())
        ).map(type => type.id);

        const matchingEmployeeTypes = employeeTypes.filter(type => 
            type.name.toLowerCase().includes(query.toLowerCase())
        ).map(type => type.id);



        const matchingAppointmentStatuses = appointmentStatuses.filter(status => 
            status.name.toLowerCase().includes(query.toLowerCase())
        ).map(status => status.id);

        // EarningTypes eliminat - nu mai avem tipuri de încasări

        const matchingServiceTypes = serviceTypes.filter(type => 
            type.name.toLowerCase().includes(query.toLowerCase())
        ).map(type => type.id);

        const matchingExpenseTypes = expenseTypes.filter(type => 
            type.name.toLowerCase().includes(query.toLowerCase())
        ).map(type => type.id);

        const [products, services, appointments, earnings, expenses, clients, employees, groups] = await Promise.all([
            // Produse - doar dacă are permisiune și feature access (filtrate pe locationId sau businessId)
            hasPermission('Produse') && hasFeatureAccess('products') ? prisma.product.findMany({
                where: {
                    ...(effectiveLocationId ? { locationId: effectiveLocationId } : { location: { businessId: businessId } }),
                    OR: [
                        { name: { contains: query, mode: 'insensitive' } },
                        { price: { equals: isNaN(Number(query)) ? undefined : Number(query) } },
                        { stock: { equals: isNaN(Number(query)) ? undefined : Number(query) } }
                    ]
                },
                take: limit,
                skip: skip,
                orderBy: [
                    { name: 'asc' }
                ]
            }) : Promise.resolve([]),

            // Servicii - doar dacă are permisiune (filtrate pe locationId sau businessId)
            hasPermission('Servicii') ? prisma.service.findMany({
                where: {
                    ...(effectiveLocationId ? { locationId: effectiveLocationId } : { location: { businessId: businessId } }),
                    OR: [
                        matchingServiceTypes.length > 0 ? { serviceTypeId: { in: matchingServiceTypes } } : {},
                        { name: { contains: query, mode: 'insensitive' } },
                        { price: { equals: isNaN(Number(query)) ? undefined : Number(query) } },
                        { duration: { equals: isNaN(Number(query)) ? undefined : Number(query) } },
                        // Căutare în produsele asociate cu serviciul
                        { 
                            serviceProducts: { 
                                some: { 
                                    product: { 
                                        name: { contains: query, mode: 'insensitive' } 
                                    } 
                                } 
                            } 
                        }
                    ]
                },
                include: {
                    serviceType: { select: { name: true } },
                    serviceProducts: {
                        include: {
                            product: { select: { name: true, salePrice: true } }
                        }
                    }
                },
                take: limit,
                skip: skip,
                orderBy: [
                    { name: 'asc' }
                ]
            }) : Promise.resolve([]),

            // Programări - doar dacă are permisiune (filtrate pe locationId sau businessId)
            hasPermission('Programări') ? prisma.appointment.findMany({
                where: {
                    ...(effectiveLocationId ? { locationId: effectiveLocationId } : { location: { businessId: businessId } }),
                    OR: [
                        matchingAppointmentStatuses.length > 0 ? { statusId: { in: matchingAppointmentStatuses } } : {},
                        { 
                            client: {
                                OR: [
                                    { firstName: { contains: query, mode: 'insensitive' } },
                                    { lastName: { contains: query, mode: 'insensitive' } }
                                ]
                            }
                        },
                        {
                            employee: {
                                OR: [
                                    { firstName: { contains: query, mode: 'insensitive' } },
                                    { lastName: { contains: query, mode: 'insensitive' } }
                                ]
                            }
                        },
                        // Căutare în serviciile programării
                        {
                            appointmentServices: {
                                some: {
                                    service: {
                                        OR: [
                                            { name: { contains: query, mode: 'insensitive' } },
                                            // Căutare și în produsele serviciilor
                                            {
                                                serviceProducts: {
                                                    some: {
                                                        product: {
                                                            name: { contains: query, mode: 'insensitive' }
                                                        }
                                                    }
                                                }
                                            }
                                        ]
                                    }
                                }
                            }
                        },
                        { price: { equals: isNaN(Number(query)) ? undefined : Number(query) } },
                        searchDate ? { date: { gte: searchDate, lt: new Date(searchDate.getTime() + 24 * 60 * 60 * 1000) } } : {}
                    ]
                },
                include: {
                    client: { select: { firstName: true, lastName: true, phone: true } },
                    employee: { select: { firstName: true, lastName: true } },
                    status: { select: { name: true } },
                    appointmentServices: {
                        include: {
                            service: {
                                select: { 
                                    name: true,
                                    serviceProducts: {
                                        include: {
                                            product: { select: { name: true } }
                                        }
                                    }
                                }
                            }
                        }
                    }
                },
                take: limit,
                skip: skip,
                orderBy: [
                    { date: 'desc' }
                ]
            }) : Promise.resolve([]),

            // Încasări - doar dacă are permisiune și feature access (filtrate pe locationId sau businessId)
            hasPermission('Încasări') && hasFeatureAccess('earnings') ? prisma.earning.findMany({
                where: {
                    ...(effectiveLocationId ? { locationId: effectiveLocationId } : { location: { businessId: businessId } }),
                    OR: [
                        // matchingEarningTypes eliminat - nu mai avem tipuri
                        { description: { contains: query, mode: 'insensitive' } },
                        {
                            client: {
                                OR: [
                                    { firstName: { contains: query, mode: 'insensitive' } },
                                    { lastName: { contains: query, mode: 'insensitive' } }
                                ]
                            }
                        },
                        {
                            employee: {
                                OR: [
                                    { firstName: { contains: query, mode: 'insensitive' } },
                                    { lastName: { contains: query, mode: 'insensitive' } }
                                ]
                            }
                        },
                        { totalPrice: { equals: isNaN(Number(query)) ? undefined : Number(query) } },
                        searchDate ? { date: { gte: searchDate, lt: new Date(searchDate.getTime() + 24 * 60 * 60 * 1000) } } : {}
                    ]
                },
                include: {
                    client: { select: { firstName: true, lastName: true, clientType: { select: { name: true } } } },
                    employee: { select: { firstName: true, lastName: true, employeeType: { select: { name: true } } } },
                    earningType: { select: { name: true } }
                },
                take: limit,
                skip: skip,
                orderBy: [
                    { date: 'desc' }
                ]
            }) : Promise.resolve([]),

            // Cheltuieli - doar dacă are permisiune și feature access (filtrate pe locationId sau businessId)
            hasPermission('Cheltuieli') && hasFeatureAccess('expenses') ? prisma.expense.findMany({
                where: {
                    ...(effectiveLocationId ? { locationId: effectiveLocationId } : { location: { businessId: businessId } }),
                    OR: [
                        matchingExpenseTypes.length > 0 ? { expenseTypeId: { in: matchingExpenseTypes } } : {},
                        { description: { contains: query, mode: 'insensitive' } },
                        { amount: { equals: isNaN(Number(query)) ? undefined : Number(query) } },
                        searchDate ? { date: { gte: searchDate, lt: new Date(searchDate.getTime() + 24 * 60 * 60 * 1000) } } : {}
                    ]
                },
                include: {
                    expenseType: { select: { name: true } }
                },
                take: limit,
                skip: skip,
                orderBy: [
                    { date: 'desc' }
                ]
            }) : Promise.resolve([]),

            // Clienți - doar dacă are permisiune (filtrați pe businessId)
            hasPermission('Clienți') ? prisma.client.findMany({
                where: {
                    businessId: businessId,  // Filtrare directă pe businessId
                    OR: [
                        matchingClientTypes.length > 0 ? { clientTypeId: { in: matchingClientTypes } } : {},
                        { firstName: { contains: query, mode: 'insensitive' } },
                        { lastName: { contains: query, mode: 'insensitive' } },
                        { phone: { contains: query } },
                        { email: { contains: query, mode: 'insensitive' } }
                    ]
                },
                include: {
                    clientType: { select: { name: true } }
                },
                take: limit,
                skip: skip,
                orderBy: [
                    { firstName: 'asc' }, { lastName: 'asc' }
                ]
            }) : Promise.resolve([]),

            // Angajați - doar dacă are permisiune (filtrați pe locationId sau businessId)
            hasPermission('Angajați') ? prisma.employee.findMany({
                where: {
                    ...(effectiveLocationId ? { locationId: effectiveLocationId } : { location: { businessId: businessId } }),
                    isWorking: true,  // Doar angajații activi
                    OR: [
                        matchingEmployeeTypes.length > 0 ? { employeeTypeId: { in: matchingEmployeeTypes } } : {},
                        { firstName: { contains: query, mode: 'insensitive' } },
                        { lastName: { contains: query, mode: 'insensitive' } },
                        { phone: { contains: query } },
                        { email: { contains: query, mode: 'insensitive' } }
                    ]
                },
                include: {
                    employeeType: { select: { name: true } },
                    location: { select: { name: true } }
                },
                take: limit,
                skip: skip,
                orderBy: [
                    { firstName: 'asc' }, { lastName: 'asc' }
                ]
            }) : Promise.resolve([]),

            // Grupuri - doar dacă are permisiune (filtrate pe businessId)
            hasPermission('Grupuri') ? prisma.group.findMany({
                where: {
                    businessId: businessId,  // Filtrare pe businessId
                    OR: [
                        { name: { contains: query, mode: 'insensitive' } }
                    ]
                },
                include: {
                    users: {
                        select: { 
                            id: true,
                            employee: { select: { firstName: true, lastName: true } }
                        }
                    },
                    groupPermissions: {
                        select: {
                            permission: { select: { name: true } }
                        }
                    }
                },
                take: limit,
                skip: skip,
                orderBy: [
                    { name: 'asc' }
                ]
            }) : Promise.resolve([])
        ]);

        // Structurăm rezultatele cu informații despre paginare
        const results = {
            products: hasPermission('Produse') && hasFeatureAccess('products') ? products : [],
            services: hasPermission('Servicii') ? services : [],
            appointments: hasPermission('Programări') ? appointments : [],
            earnings: hasPermission('Încasări') && hasFeatureAccess('earnings') ? earnings : [],
            expenses: hasPermission('Cheltuieli') && hasFeatureAccess('expenses') ? expenses : [],
            clients: hasPermission('Clienți') ? clients : [],
            employees: hasPermission('Angajați') ? employees : [],
            groups: hasPermission('Grupuri') ? groups : [],
            pagination: {
                page,
                limit,
                hasMore: false // Va fi calculat în frontend
            }
        };

        res.json(results);
    } catch (error) {
        console.error('Eroare în căutare:', error);
        res.status(500).json({ error: 'Eroare la căutare' });
    }
};
