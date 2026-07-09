import { Request, Response } from "express";
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";

export const getPermissionTypes = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const permissionTypes = await prisma.permissionType.findMany({
      orderBy: {
        id: 'asc'
      }
    });
    

    res.json(permissionTypes);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getPermissions = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const permissions = await prisma.permission.findMany({
      include: {
        permissionType: true
      },
      orderBy: [
        {id: 'asc'}
      ]
    });


    res.json(permissions);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getGroups = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    const groups = await prisma.group.findMany({
      where: {
        businessId: businessId  // Filtrare pe businessId
      },
      include: {
        users: {
          include: {
            employee: true
          }
        },
        groupPermissions: {
          include: {
            permission: {
              include: {
                permissionType: true
              }
            }
          }
        }
      },
      orderBy: [
        {id: 'asc'}
      ]
    });


    res.json(groups);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getGroupById = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    const group = await prisma.group.findFirst({ 
      where: { 
        id: Number(id),
        businessId: businessId  // Filtrare pe businessId
      },
      include: {
        users: {
          include: {
            employee: true
          }
        },
        groupPermissions: {
          include: {
            permission: {
              include: {
                permissionType: true
              }
            }
          }
        }
      }
    });
    
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }
    
    // Procesăm permisiunile pentru a le grupa după tip
    const permissions = group.groupPermissions.map(gp => gp.permission);
    const groupedPermissions = {
      vizualizare: permissions.filter(p => p.permissionType.name === 'Vizualizare'),
      manipulare: permissions.filter(p => p.permissionType.name === 'Manipulare')
    };
    
    // Formatăm datele pentru frontend
    const formattedGroup = {
      id: group.id,
      name: group.name,
      businessId: group.businessId,
      permissions: groupedPermissions,
      users: group.users.map(user => ({
        id: user.id,
        employeeId: user.employeeId,
        employee: user.employee
      }))
    };
    
    res.json(formattedGroup);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const addGroup = async (req: Request, res: Response) => {
  const { name, permissionIds, userIds } = req.body;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm dacă există deja un grup cu același nume în acest business
    const existingGroup = await prisma.group.findFirst({
      where: { 
        name,
        businessId: businessId  // Filtrare pe businessId
      }
    });

    if (existingGroup) {
      return res.status(400).json({ 
        message: "Există deja un grup cu acest nume!",
        field: "name"
      });
    }

    // Creează grupul cu businessId setat automat
    const newGroup = await prisma.group.create({
      data: {
        name,
        businessId: businessId  // Setează businessId automat
      },
    });

    // Adăugăm permisiunile pentru grup dacă sunt furnizate
    if (permissionIds && Array.isArray(permissionIds) && permissionIds.length > 0) {
      const groupPermissionsData = permissionIds.map((permissionId: number) => ({
        groupId: newGroup.id,
        permissionId: permissionId
      }));
      
      await prisma.groupPermissions.createMany({
        data: groupPermissionsData
      });
    }

    // Adăugăm utilizatorii la grup dacă sunt furnizați
    if (userIds && Array.isArray(userIds) && userIds.length > 0) {
      await prisma.user.updateMany({
        where: {
          id: { in: userIds },
          employee: {
            location: {
              businessId: businessId  // Verificăm că utilizatorii aparțin aceluiași business
            }
          }
        },
        data: {
          groupId: newGroup.id
        }
      });
    }

    res.status(201).json(newGroup);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const updateGroup = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, permissionIds, userIds } = req.body;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm dacă grupul există în acest business
    const existingGroup = await prisma.group.findFirst({
      where: {
        id: Number(id),
        businessId: businessId  // Filtrare pe businessId
      }
    });
    
    if (!existingGroup) {
      return res.status(404).json({ message: "Group not found" });
    }
    
    // Verificăm dacă există alt grup cu același nume în acest business
    const duplicateGroup = await prisma.group.findFirst({
      where: { 
        name,
        id: { not: Number(id) },
        businessId: businessId  // Filtrare pe businessId
      }
    });

    if (duplicateGroup) {
      return res.status(400).json({ 
        message: "Există deja alt grup cu acest nume!",
        field: "name"
      });
    }

    // Actualizează grupul
    const updatedGroup = await prisma.group.update({
      where: { 
        id: Number(id)
      },
      data: {
        name,
      },
    });

    // Actualizăm permisiunile pentru grup
    if (permissionIds && Array.isArray(permissionIds)) {
      // Șterge toate permisiunile existente pentru grup
      await prisma.groupPermissions.deleteMany({
        where: {
          groupId: Number(id)
        }
      });
      
      // Adaugă noile permisiuni
      if (permissionIds.length > 0) {
        const groupPermissionsData = permissionIds.map((permissionId: number) => ({
          groupId: Number(id),
          permissionId: permissionId
        }));
        
        await prisma.groupPermissions.createMany({
          data: groupPermissionsData
        });
      }
    }

    // Actualizăm utilizatorii asociați cu grupul
    if (userIds && Array.isArray(userIds)) {
      // Înainte să setăm noii utilizatori, resetăm toți utilizatorii care erau în acest grup
      await prisma.user.updateMany({
        where: {
          groupId: Number(id)
        },
        data: {
          groupId: null
        }
      });
      
      // Setăm noii utilizatori în grup
      if (userIds.length > 0) {
        await prisma.user.updateMany({
          where: {
            id: { in: userIds },
            employee: {
              location: {
                businessId: businessId  // Verificăm că utilizatorii aparțin aceluiași business
              }
            }
          },
          data: {
            groupId: Number(id)
          }
        });
      }
    }

    res.json(updatedGroup);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteGroup = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verificăm dacă grupul există în acest business
    const existingGroup = await prisma.group.findFirst({
      where: {
        id: Number(id),
        businessId: businessId
      }
    });
    
    if (!existingGroup) {
      return res.status(404).json({ message: "Group not found" });
    }
    
    // Eliberăm toți utilizatorii din grup (setăm groupId la null)
    await prisma.user.updateMany({
      where: { 
        groupId: Number(id),
        employee: {
          location: {
            businessId: businessId  // Verificăm că utilizatorii aparțin aceluiași business
          }
        }
      },
      data: {
        groupId: null
      }
    });
    
    // Ștergem toate permisiunile asociate cu grupul
    await prisma.groupPermissions.deleteMany({
      where: {
        groupId: Number(id)
      }
    });
    
    // Ștergem grupul
    await prisma.group.delete({ 
      where: { 
        id: Number(id)
      } 
    });
    
    res.json({ message: "Group deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getAllPermissions = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const permissions = await prisma.permission.findMany({
      include: {
        permissionType: true
      }
    });

    // Obținem tipurile de permisiuni
    const permissionTypes = await prisma.permissionType.findMany();
    const viewTypeId = permissionTypes.find(type => type.name === 'Vizualizare')?.id;
    const manipulateTypeId = permissionTypes.find(type => type.name === 'Manipulare')?.id;

    const groupedPermissions = {
      vizualizare: permissions.filter(p => p.permissionTypeId === viewTypeId),
      manipulare: permissions.filter(p => p.permissionTypeId === manipulateTypeId)
    };


    res.json(groupedPermissions);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getAvailableUsers = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    const { groupId } = req.params;
    
    // Grupurile sunt pentru tot business-ul, nu pentru o anumită locație
    // Luăm toți angajații din business (inclusiv administratorii)
    const users = await prisma.user.findMany({
      where: {
        employee: {
          OR: [
            { locationId: null }, // Administratori
            { 
              location: {
                businessId: businessId
              }
            } // Toți angajații din business
          ]
        },
        OR: [
          { groupId: null },
          groupId ? { groupId: Number(groupId) } : {}
        ]
      },
      include: {
        employee: {
          select: {
            firstName: true,
            lastName: true,
            locationId: true
          }
        }
      },
      orderBy: {
        id: 'asc'
      }
    });

    const formattedUsers = users.map(user => ({
      id: user.id,
      employeeId: user.employeeId,
      fullName: `${user.employee.firstName} ${user.employee.lastName}`,
      locationId: user.employee.locationId
    }));

    res.json(formattedUsers);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};
