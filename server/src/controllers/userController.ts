import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { Request, Response } from "express";
import nodemailer from "nodemailer";
import { getPrismaClient, getBusinessId } from "../utils/prismaClient";

export const loginUser = async (req: Request, res: Response) => {
  const { email, password } = req.body;

  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Găsește angajatul în business-ul corect cu emailul specificat
    const employee = await prisma.employee.findFirst({
      where: { 
        email,
        OR: [
          { location: { businessId: businessId } },  // Angajați cu locație specifică
          { locationId: null, location: null }        // Administratori fără locație
        ]
      },
      include: {
        user: {
          include: {
            group: {
              include: {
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
            }
          }
        },
        employeeType: true,
        location: {
          include: {
            business: true
          }
        }
      }
    });

    if (!employee || !employee.user) {
      return res.status(400).json({ message: "Credențiale invalide" });
    }

    // Verifică parola
    const isPasswordValid = await bcrypt.compare(password, employee.user.password);
    if (!isPasswordValid) {
      return res.status(400).json({ message: "Credențiale invalide" });
    }

    // Creează token-ul JWT
    const token = jwt.sign(
      { 
        userId: employee.user.id, 
        employeeId: employee.id,
        businessId: businessId  // Include businessId în token
      },
      process.env.JWT_SECRET as string,
      { expiresIn: "30d" }
    );

    res.json({
      token,
      employee: {
        id: employee.id,
        firstName: employee.firstName,
        lastName: employee.lastName,
        email: employee.email,
        employeeType: employee.employeeType,
        businessId: employee.location?.businessId || null,
        locationId: employee.locationId
      },
      user: {
        id: employee.user.id,
        groupId: employee.user.groupId,
        group: employee.user.group
      }
    });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const registerUser = async (req: Request, res: Response) => {
  const { employeeId, password, groupId } = req.body;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verifică că angajatul există în business-ul corect
    const employee = await prisma.employee.findFirst({
      where: { 
        id: employeeId,
        OR: [
          { location: { businessId: businessId } },  // Angajați cu locație specifică
          { locationId: null }                       // Administratori fără locație
        ]
      },
      include: {
        user: true,
        location: {
          include: {
            business: true
          }
        }
      }
    });

    if (!employee) {
      return res.status(404).json({ message: "Angajatul nu a fost găsit în acest business" });
    }

    if (employee.user) {
      return res.status(400).json({ message: "Angajatul are deja un utilizator asociat" });
    }

    // Verifică că grupul aparține business-ului corect (dacă este specificat)
    if (groupId) {
      const group = await prisma.group.findFirst({
        where: {
          id: groupId,
          businessId: businessId  // Filtrare pe businessId
        }
      });

      if (!group) {
        return res.status(404).json({ message: "Grupul nu a fost găsit în acest business" });
      }
    }

    // Hash parola
    const hashedPassword = await bcrypt.hash(password, 10);

    // Verificăm dacă angajatul este administrator și îl asociem la grupul Administratori
    let finalGroupId = groupId || null;
    if (!groupId && employee.employeeType?.name === "Administrator") {
      // Găsim grupul Administratori pentru acest business
      const adminGroup = await prisma.group.findFirst({
        where: {
          name: "Administratori",
          businessId: businessId
        }
      });
      
      if (adminGroup) {
        finalGroupId = adminGroup.id;
      }
    }

    // Creează utilizatorul
    const newUser = await prisma.user.create({
      data: {
        employeeId,
        password: hashedPassword,
        groupId: finalGroupId
      },
      include: {
        employee: true,
        group: {
          include: {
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
        }
      }
    });

    res.status(201).json({
      id: newUser.id,
      employeeId: newUser.employeeId,
      employee: newUser.employee,
      groupId: newUser.groupId,
      group: newUser.group
    });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getUsers = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    const users = await prisma.user.findMany({
      where: {
        employee: {
          OR: [
            { location: { businessId: businessId } },  // Angajați cu locație specifică
            { locationId: null }                       // Administratori fără locație
          ],
          employeeType: {
            name: { not: "Administrator" }
          }
        }
      },
      include: {
        employee: {
          include: {
            employeeType: true,
    
          }
        },
        group: {
          include: {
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
        }
      },
      orderBy: {
        id: 'asc'
      }
    });

    res.json(users);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getUserById = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    const user = await prisma.user.findFirst({
      where: {
        id: Number(id),
        employee: {
          OR: [
            { location: { businessId: businessId } },  // Angajați cu locație specifică
            { locationId: null }                       // Administratori fără locație
          ]
        }
      },
      include: {
        employee: {
          include: {
            employeeType: true,
    
          }
        },
        group: {
          include: {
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
        }
      }
    });

    if (!user) {
      return res.status(404).json({ message: "User not found in this business" });
    }

    res.json(user);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const updateUser = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { groupId, password } = req.body;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verifică că utilizatorul există în business-ul corect
    const existingUser = await prisma.user.findFirst({
      where: {
        id: Number(id),
        employee: {
          OR: [
            { location: { businessId: businessId } },  // Angajați cu locație specifică
            { locationId: null }                       // Administratori fără locație
          ]
        }
      }
    });

    if (!existingUser) {
      return res.status(404).json({ message: "User not found in this business" });
    }

    // Verifică că grupul aparține business-ului corect (dacă este specificat)
    if (groupId) {
      const group = await prisma.group.findFirst({
        where: {
          id: groupId,
          businessId: businessId  // Filtrare pe businessId
        }
      });

      if (!group) {
        return res.status(404).json({ message: "Grupul nu a fost găsit în acest business" });
      }
    }

    const updateData: any = {};
    
    if (groupId !== undefined) {
      updateData.groupId = groupId;
    }
    
    if (password && password.trim() !== '') {
      updateData.password = await bcrypt.hash(password, 10);
    }

    const updatedUser = await prisma.user.update({
      where: { id: Number(id) },
      data: updateData,
      include: {
        employee: {
          include: {
            employeeType: true,
    
          }
        },
        group: {
          include: {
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
        }
      }
    });

    res.json(updatedUser);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteUser = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    const prisma = getPrismaClient(req);
    const businessId = getBusinessId(req);
    
    // Verifică că utilizatorul există în business-ul corect
    const user = await prisma.user.findFirst({
      where: {
        id: Number(id),
        employee: {
          OR: [
            { location: { businessId: businessId } },  // Angajați cu locație specifică
            { locationId: null }                       // Administratori fără locație
          ]
        }
      }
    });

    if (!user) {
      return res.status(404).json({ message: "User not found in this business" });
    }

    await prisma.user.delete({ 
      where: { id: Number(id) } 
    });

    res.json({ message: "User deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};

export const requestPasswordReset = async (req: Request, res: Response) => {
  const { email } = req.body;
  const prisma = getPrismaClient(req);

  try {
    const employee = await prisma.employee.findUnique({
      where: { email },
      include: { user: true }
    });
    
    if (!employee || !employee.user) {
      return res.status(404).json({ message: "Emailul nu există." });
    }

    // Verifică configurațiile email
    if (!process.env.EMAIL_HOST || !process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
      return res.status(500).json({ message: "Configurație email lipsă" });
    }

    const token = jwt.sign({ id: employee.user.id }, process.env.JWT_SECRET!, { expiresIn: "5m" });

    const transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: parseInt(process.env.EMAIL_PORT || "587"),
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
      tls: {
        rejectUnauthorized: false,
      },
      requireTLS: true,
    });

    // Detectează automat URL-ul frontend-ului bazat pe cererea primită
    const origin = req.headers.origin || '';
    const host = req.headers.host || '';
    let frontendUrl = 'http://localhost:5173'; // fallback pentru dezvoltare
    
    if (origin && origin.includes('.axd-aphrodite.com')) {
      frontendUrl = origin;
    } else if (host && host.includes('.axd-aphrodite.com')) {
      frontendUrl = `https://${host.replace(/:\d+$/, '')}`;
    }

    const resetLink = `${frontendUrl}/reset-password/${token}`;

    const mailOptions = {
              from: "office@axd-technologies.com",
      to: employee.email,
              replyTo: "office@axd-technologies.com",
      subject: `Resetare Parolă - Aphrodite`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border-radius: 12px; overflow: hidden;">
          <div style="background-color: #1a1a66; color: white; padding: 20px; text-align: center;">
            <h1 style="margin: 0;">Aphrodite</h1>
            <h2 style="margin: 10px 0 0 0; font-weight: normal;">Resetare Parolă</h2>
          </div>
          
          <div style="padding: 30px; background-color: #f9f9f9;">
            <p style="font-size: 16px; margin-bottom: 20px;">Bună ziua <strong>${employee.firstName} ${employee.lastName}</strong>,</p>
            
            <p style="font-size: 16px; margin-bottom: 30px;">Ați solicitat resetarea parolei pentru contul dumneavoastră.</p>
            
            <div style="background-color: white; padding: 20px; border-radius: 8px; margin-bottom: 20px; border: 2px solid #1a1a66;">
              <h3 style="color: #1a1a66; margin-top: 0;">Instrucțiuni:</h3>
              <p style="font-size: 16px; margin-bottom: 20px;">Pentru a reseta parola, faceți clic pe butonul de mai jos. Acest link este valabil doar <strong>5 minute</strong>.</p>
              
              <div style="text-align: center; margin: 30px 0;">
                <a href="${resetLink}" style="background-color: #1a1a66; color: white; padding: 12px 30px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; display: inline-block;">
                  Resetează Parola
                </a>
              </div>
            </div>
            
            <div style="background-color: #fff3cd; padding: 15px; border-radius: 8px; border-left: 4px solid #ffc107; margin-bottom: 20px;">
              <p style="margin: 0; font-size: 14px; color: #856404;">
                <strong>Atenție:</strong> Dacă nu ați solicitat resetarea parolei, ignorați acest email. Parola dumneavoastră va rămâne neschimbată.
              </p>
            </div>
            
            <div style="background-color: #f8d7da; padding: 15px; border-radius: 8px; border-left: 4px solid #dc3545;">
              <p style="margin: 0; font-size: 14px; color: #721c24;">
                <strong>Important:</strong> Acest link expiră în 5 minute din motive de securitate.
              </p>
            </div>
            
            <div style="border-top: 1px solid #ddd; padding-top: 20px; margin-top: 30px; text-align: center; color: #666; font-size: 14px;">
              <p>Acest email a fost trimis automat de sistemul Aphrodite.</p>
            </div>
          </div>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    res.json({ message: "Email trimis! Verifică inbox-ul." });
  } catch (error) {
    res.status(500).json({ message: "Eroare internă a serverului" });
  }
};

export const resetPassword = async (req: Request, res: Response) => {
  const { token } = req.params;
  const { password } = req.body;
  const prisma = getPrismaClient(req);

  try {
    const decoded: any = jwt.verify(token, process.env.JWT_SECRET!);
    const hashedPassword = await bcrypt.hash(password, 10);

    await prisma.user.update({
      where: { id: decoded.id },
      data: { password: hashedPassword },
    });

    res.json({ message: "Parola resetată cu succes!" });
  } catch (err) {
    res.status(400).json({ message: "Token invalid sau expirat." });
  }
};

export const getUserPermissions = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const prisma = getPrismaClient(req);
    
    if (!id) {
      return res.status(400).json({ message: "ID utilizator necesar!" });
    }

    const user = await prisma.user.findUnique({
      where: { id: Number(id) },
      include: {
        group: {
          include: {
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
        }
      }
    });

    if (!user) {
      return res.status(404).json({ message: "Utilizator negăsit!" });
    }

    if (!user.group) {
      return res.json({ permissions: [] });
    }

    const permissions = user.group.groupPermissions.map(gp => ({
      id: gp.permission.id,
      name: gp.permission.name,
      type: gp.permission.permissionType.name
    }));

    return res.json({ permissions });
  } catch (error) {
    return res.status(500).json({ message: "Eroare internă a serverului" });
  }
};

export const getUsername = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const prisma = getPrismaClient(req);
    
    if (!id) {
      return res.status(400).json({ message: "ID utilizator necesar!" });
    }

    const user = await prisma.user.findUnique({
      where: { id: Number(id) },
      include: {
        employee: {
          include: {
            employeeType: true,
    
          }
        }
      }
    });

    if (!user) {
      return res.status(404).json({ message: "Utilizator negăsit!" });
    }

    if (!user.employee) {
      return res.status(404).json({ message: "Angajat negăsit pentru acest utilizator!" });
    }

    return res.json(user.employee);
  } catch (error) {
    return res.status(500).json({ message: "Eroare internă a serverului" });
  }
};
