-- Add 3-level classification grouping columns to product_categories and backfill 26 official OCOP categories (QD 26/2026/QD-TTg).
ALTER TABLE "product_categories"
  ADD COLUMN "groupName" VARCHAR(255),
  ADD COLUMN "subGroupName" VARCHAR(255);

UPDATE "product_categories" AS c
SET
  "groupName" = v."groupName",
  "subGroupName" = v."subGroupName"
FROM (VALUES
  ('fresh-produce', 'SẢN PHẨM THỰC PHẨM', 'Thực phẩm tươi sống'),
  ('fresh-animal-products', 'SẢN PHẨM THỰC PHẨM', 'Thực phẩm tươi sống'),
  ('processed-grains', 'SẢN PHẨM THỰC PHẨM', 'Thực phẩm thô, sơ chế'),
  ('honey-and-other-agri-food', 'SẢN PHẨM THỰC PHẨM', 'Thực phẩm thô, sơ chế'),
  ('ready-to-eat', 'SẢN PHẨM THỰC PHẨM', 'Thực phẩm chế biến'),
  ('grain-products', 'SẢN PHẨM THỰC PHẨM', 'Thực phẩm chế biến'),
  ('processed-produce', 'SẢN PHẨM THỰC PHẨM', 'Thực phẩm chế biến'),
  ('processed-animal-and-agri-food', 'SẢN PHẨM THỰC PHẨM', 'Thực phẩm chế biến'),
  ('liquid-condiments', 'SẢN PHẨM THỰC PHẨM', 'Gia vị'),
  ('other-condiments', 'SẢN PHẨM THỰC PHẨM', 'Gia vị'),
  ('tea', 'SẢN PHẨM THỰC PHẨM', 'Chè'),
  ('herbal-tea', 'SẢN PHẨM THỰC PHẨM', 'Chè'),
  ('coffee-cocoa', 'SẢN PHẨM THỰC PHẨM', NULL),
  ('white-liquor', 'ĐỒ UỐNG', 'Đồ uống có cồn'),
  ('other-alcoholic-drinks', 'ĐỒ UỐNG', 'Đồ uống có cồn'),
  ('bottled-water', 'ĐỒ UỐNG', 'Đồ uống không cồn'),
  ('other-non-alcoholic-drinks', 'ĐỒ UỐNG', 'Đồ uống không cồn'),
  ('herbal-functional-products', 'DƯỢC LIỆU VÀ SẢN PHẨM TỪ DƯỢC LIỆU', NULL),
  ('herbal-cosmetics', 'DƯỢC LIỆU VÀ SẢN PHẨM TỪ DƯỢC LIỆU', NULL),
  ('essential-oils-and-herbs', 'DƯỢC LIỆU VÀ SẢN PHẨM TỪ DƯỢC LIỆU', NULL),
  ('handicraft', 'THỦ CÔNG MỸ NGHỆ', NULL),
  ('textiles-apparel', 'THỦ CÔNG MỸ NGHỆ', NULL),
  ('flowers', 'SINH VẬT CẢNH', NULL),
  ('ornamental-plants', 'SINH VẬT CẢNH', NULL),
  ('ornamental-animals', 'SINH VẬT CẢNH', NULL),
  ('community-ecotourism', 'DỊCH VỤ DU LỊCH CỘNG ĐỒNG, DU LỊCH SINH THÁI VÀ ĐIỂM DU LỊCH', NULL)
) AS v("id", "groupName", "subGroupName")
WHERE c."id" = v."id";
