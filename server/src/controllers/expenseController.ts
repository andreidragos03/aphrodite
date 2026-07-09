import { Request, Response } from "express";
import { getPrismaClient } from "../utils/prismaClient";

export const getExpenses = async (req: Request, res: Response) => {
  try {
    const prisma = getPrismaClient(req);
    const { locationId } = req.query;

    if (!locationId) {
      return res.status(400).json({ message: "locationId este obligatoriu" });
    }

    const expenses = await prisma.expense.findMany({
      where: {
        locationId: parseInt(locationId as string)
      },
      orderBy: [
        { date: 'desc' }
      ]
    });

    res.json(expenses);
  } catch (error) {
    res.status(500).json({ message: "Internal Server Error" });
  }
};


