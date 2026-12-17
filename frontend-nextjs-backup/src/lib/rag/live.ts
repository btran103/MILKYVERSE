import type { RowDataPacket } from "mysql2";
import { getPool } from "./db";

export interface LiveProduct {
  id: number;
  name: string;
  slug: string;
  category: string;
  productType: string;
  price: number;
  imageUrl: string;
  isActive: boolean;
  inStock: boolean;
  description: string;
  /** Nguyên liệu theo công thức (rỗng nếu hệ thống chưa có dữ liệu công thức). */
  ingredients: string[];
  /** Có ít nhất 1 nguyên liệu trong công thức đã hết (CurrentStock <= 0) -> không thể pha chế. */
  hasDepletedIngredient: boolean;
}

/**
 * Dữ liệu nghiệp vụ biến động (giá, tồn kho, trạng thái bán) luôn đọc trực tiếp từ MySQL,
 * KHÔNG lấy từ nội dung vector. Còn hàng = StockStatus > 0 VÀ mọi nguyên liệu trong công thức còn tồn.
 */
export async function getLiveProducts(ids: number[]): Promise<LiveProduct[]> {
  if (ids.length === 0) return [];
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT p.Id, p.Name, p.Slug, p.Description, p.BasePrice, p.ImageUrl, p.IsActive, p.StockStatus,
            p.ProductType, c.Name AS CategoryName,
            (SELECT GROUP_CONCAT(DISTINCT i.Name SEPARATOR '|')
               FROM Recipes r JOIN RecipeIngredients ri ON ri.RecipeId = r.Id
               JOIN Ingredients i ON i.Id = ri.IngredientId
              WHERE r.ProductId = p.Id) AS Ingr,
            (SELECT COUNT(*)
               FROM Recipes r JOIN RecipeIngredients ri ON ri.RecipeId = r.Id
               JOIN Ingredients i ON i.Id = ri.IngredientId
              WHERE r.ProductId = p.Id AND i.IsActive = 1 AND i.CurrentStock <= 0) AS Depleted
       FROM Products p JOIN Categories c ON c.Id = p.CategoryId
      WHERE p.Id IN (?)`,
    [ids]
  );
  return rows.map(toLive);
}

/** Lọc sản phẩm đang bán trong ngân sách (dùng cho truy vấn kiểu "có 40k..."). */
export async function getProductIdsWithinBudget(
  maxPrice: number,
  productType = "DRINK"
): Promise<number[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT Id FROM Products
      WHERE IsActive = 1 AND StockStatus > 0 AND BasePrice <= ? AND ProductType = ?`,
    [maxPrice, productType]
  );
  return rows.map((r) => r.Id as number);
}

function toLive(r: RowDataPacket): LiveProduct {
  return {
    id: r.Id,
    name: r.Name,
    slug: r.Slug,
    category: r.CategoryName,
    productType: r.ProductType,
    price: Number(r.BasePrice),
    imageUrl: r.ImageUrl,
    isActive: Boolean(r.IsActive),
    inStock: Number(r.StockStatus) > 0 && Number(r.Depleted ?? 0) === 0,
    description: r.Description,
    ingredients: r.Ingr ? String(r.Ingr).split("|") : [],
    hasDepletedIngredient: Number(r.Depleted ?? 0) > 0,
  };
}

export interface LivePromotion {
  code: string;
  description: string;
  discountPercent: number;
  discountAmount: number;
  minOrderValue: number;
  endDate: string;
  remaining: number;
}

/** Khuyến mãi đang hiệu lực – luôn đọc trực tiếp từ MySQL, không dùng vector. */
export async function getActivePromotions(): Promise<LivePromotion[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT Code, Description, DiscountPercent, DiscountAmount, MinOrderValue, EndDate, MaxUsage, UsedCount
       FROM Promotions
      WHERE IsActive = 1 AND NOW() BETWEEN StartDate AND EndDate AND UsedCount < MaxUsage
      ORDER BY EndDate ASC
      LIMIT 10`
  );
  return rows.map((r) => ({
    code: r.Code,
    description: r.Description,
    discountPercent: Number(r.DiscountPercent),
    discountAmount: Number(r.DiscountAmount),
    minOrderValue: Number(r.MinOrderValue),
    endDate: new Date(r.EndDate).toLocaleDateString("vi-VN"),
    remaining: Number(r.MaxUsage) - Number(r.UsedCount),
  }));
}

export async function getActiveToppings(): Promise<{ id: number; name: string; price: number }[]> {
  const [rows] = await getPool().query<RowDataPacket[]>(
    `SELECT Id, Name, Price FROM Toppings WHERE IsAvailable = 1 ORDER BY Name`
  );
  return rows.map((r) => ({ id: r.Id, name: r.Name, price: Number(r.Price) }));
}
