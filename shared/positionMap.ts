/**
 * Hiring Operation: (Kho, Vị trí) -> Phòng/Ban, Khối, Rank. GENERATED from "Hiring Operation.xlsx" — do not edit by hand.
 * Region and Location are derived from the Site through the Region -> Location -> Site hierarchy.
 * Dept names follow the Drop-list (WFM/C&B/HRBP/Recruitment/L&D -> HR, ...).
 * A position with two ranks (e.g. "4C/4B") lists both; the first is the default.
 */

import { normalizePosition } from './positionCatalog.ts';
import { renameSite } from './siteNames.ts';
import { ffmPositionInfo, sitePositionInfo } from './sitePositions.ts';

export type PositionInfo = { dept: string; unit: string; ranks: string[] };

/** [site, position, dept, unit, ranks] */
export const POSITION_ROWS: [string, string, string, string, string[]][] = [["Retail Hưng Yên","Trưởng Phòng","Ambient Retail","Chuỗi Cung ứng",["3B"]],
  ["Retail Hưng Yên","Trưởng kho","Ambient Retail","Chuỗi Cung ứng",["4A"]],
  ["Retail Hưng Yên","Giám sát kho vận","Ambient Retail","Chuỗi Cung ứng",["4B"]],
  ["Retail Hưng Yên","Giám sát kế hoạch kho vận","Ambient Retail","Chuỗi Cung ứng",["4B"]],
  ["Retail Hưng Yên","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Hưng Yên","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Hưng Yên","Nhân viên Kho Pick/Pack","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Hưng Yên","Nhân viên Kho Fix","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Hưng Yên","Nhân viên lái xe nâng Reachtruck","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Hưng Yên","Nhân viên Lái xe nâng Forklift","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Hưng Yên","Chuyên viên An Ninh","Security & Safety","Chuỗi Cung ứng",["5B"]],
  ["Retail Hải Phòng","Trưởng kho","Ambient Retail","Chuỗi Cung ứng",["4A"]],
  ["Retail Hải Phòng","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Hải Phòng","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Hải Phòng","Nhân viên Kho Pick/Pack","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Hải Phòng","Nhân viên Kho Fix","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Hải Phòng","Nhân viên lái xe nâng Readtruck","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Hải Phòng","Nhân viên Lái xe nâng Forklift","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Hải Phòng","Chuyên viên hỗ trợ vận hành","Ambient Retail","Chuỗi Cung ứng",["5A"]],
  ["Retail Bắc Ninh","Trưởng kho","Ambient Retail","Chuỗi Cung ứng",["4A"]],
  ["Retail Bắc Ninh","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Bắc Ninh","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Bắc Ninh","Nhân viên Kho Pick/Pack","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Bắc Ninh","Nhân viên Kho Fix","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Bắc Ninh","Nhân viên Lái xe nâng","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Bắc Ninh","Chuyên viên hỗ trợ vận hành","Ambient Retail","Chuỗi Cung ứng",["5A"]],
  ["Retail Phú Thọ","Trưởng kho","Ambient Retail","Chuỗi Cung ứng",["4A"]],
  ["Retail Phú Thọ","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Phú Thọ","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Phú Thọ","Nhân viên Kho Pick/Pack","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Phú Thọ","Nhân viên Kho Fix","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Phú Thọ","Nhân viên Lái xe nâng","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Bình Dương 1","Trưởng kho","Ambient Retail","Chuỗi Cung ứng",["4A"]],
  ["Retail Bình Dương 1","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Bình Dương 1","Trưởng nhóm Điều phối Giao vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Bình Dương 1","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Bình Dương 1","Nhân viên Kho","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Bình Dương 1","Nhân viên Lái xe nâng","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Bình Dương 1","Chuyên viên An Ninh","Security & Safety","Chuỗi Cung ứng",["5B"]],
  ["Retail Bình Dương 3","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Bình Dương 3","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Bình Dương 3","Nhân viên Kho","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Bình Dương 3","Nhân viên Lái xe nâng","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Bình Dương PL","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Bình Dương PL","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Bình Dương PL","Nhân viên Kho","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Bình Dương PL","Nhân viên Lái xe nâng","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Cần Thơ","Trưởng kho","Ambient Retail","Chuỗi Cung ứng",["4A"]],
  ["Retail Cần Thơ","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Cần Thơ","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Cần Thơ","Nhân viên Kho","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Cần Thơ","Nhân viên Lái xe nâng","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Nghệ An","Trưởng kho","Ambient Retail","Chuỗi Cung ứng",["4A"]],
  ["Retail Nghệ An","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Nghệ An","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Nghệ An","Nhân viên Kho","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Nghệ An","Nhân viên Lái xe nâng","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Đà Nẵng","Trưởng kho","Ambient Retail","Chuỗi Cung ứng",["4A"]],
  ["Retail Đà Nẵng","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Đà Nẵng","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Khánh Hòa","Trưởng kho","Ambient Retail","Chuỗi Cung ứng",["4A"]],
  ["Retail Khánh Hòa","Trưởng nhóm Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["4C"]],
  ["Retail Khánh Hòa","Chuyên viên Điều phối Kho vận","Ambient Retail","Chuỗi Cung ứng",["5B"]],
  ["Retail Khánh Hòa","Nhân viên Kho","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Khánh Hòa","Nhân viên Lái xe nâng","Ambient Retail","Chuỗi Cung ứng",["6A"]],
  ["Retail Khánh Hòa","Chuyên viên hỗ trợ vận hành","Ambient Retail","Chuỗi Cung ứng",["5A"]],
  ["FMCG Hải Phòng","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["4C","6A"]],
  ["FMCG Hải Phòng","Chuyên viên Quản lý Kho","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Hải Phòng","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Hải Phòng","Nhân viên Vận hành Kho","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Hải Phòng","Nhân viên Lái xe nâng","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Hải Dương","Phó Trưởng Bộ Phận Kho Vận","Ambient FMCG","Chuỗi Cung ứng",["4C","4B"]],
  ["FMCG Hải Dương","CV Kiểm Soát Số Liệu Kho Vận Cấp Cao","Ambient FMCG","Chuỗi Cung ứng",["5A"]],
  ["FMCG Hải Dương","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Hải Dương","Chuyên viên Quản lý Kho","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Hải Dương","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Hải Dương","Giám Sát An Toàn, Sức Khỏe Và Môi Trường","Ambient FMCG","Chuỗi Cung ứng",["5B"]],
  ["FMCG Hải Dương","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Hải Dương","Nhân viên Vận hành Kho","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Hải Dương","Nhân viên Lái xe nâng","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Hưng Yên","Trưởng Bộ Phận Quản Lý Kho Vận Cấp Cao","Ambient FMCG","Chuỗi Cung ứng",["3A"]],
  ["FMCG Hưng Yên","Phó Trưởng BP Kiểm Soát Số Liệu Kho Vận","Ambient FMCG","Chuỗi Cung ứng",["4A"]],
  ["FMCG Hưng Yên","Giám Sát kho","Ambient FMCG","Chuỗi Cung ứng",["4C"]],
  ["FMCG Hưng Yên","Giám Sát Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["4C"]],
  ["FMCG Hưng Yên","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Hưng Yên","Chuyên viên Quản lý Kho","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Hưng Yên","CV An Toàn, Sức Khỏe, Môi Trường","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Hưng Yên","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Hưng Yên","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Hưng Yên","Nhân viên Vận hành Kho","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Hưng Yên","Nhân viên Lái xe nâng","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Nghệ An","Trưởng Bộ Phận Trung Tâm Phân Phối","Ambient FMCG","Chuỗi Cung ứng",["4A"]],
  ["FMCG Nghệ An","Giám Sát kho","Ambient FMCG","Chuỗi Cung ứng",["4C","4B"]],
  ["FMCG Nghệ An","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Nghệ An","Chuyên viên Quản lý Kho","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Nghệ An","CV An Toàn, Sức Khỏe, Môi Trường Cấp Cao","Ambient FMCG","Chuỗi Cung ứng",["5B"]],
  ["FMCG Nghệ An","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Nghệ An","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Nghệ An","Nhân viên Vận hành Kho","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Nghệ An","Nhân viên Lái xe nâng","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Sóng Thần (Kerry)","Trưởng phòng Quản lý Kho vận","Ambient FMCG","Chuỗi Cung ứng",["3C"]],
  ["FMCG Sóng Thần (Kerry)","Phó Trưởng Bộ Phận Kho Vận","Ambient FMCG","Chuỗi Cung ứng",["4A"]],
  ["FMCG Sóng Thần (Kerry)","Phó Trưởng BP Kiểm Soát Số Liệu Kho Vận","Ambient FMCG","Chuỗi Cung ứng",["4B"]],
  ["FMCG Sóng Thần (Kerry)","Giám Sát kho","Ambient FMCG","Chuỗi Cung ứng",["4C"]],
  ["FMCG Sóng Thần (Kerry)","Giám Sát Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["4C"]],
  ["FMCG Sóng Thần (Kerry)","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Sóng Thần (Kerry)","Chuyên viên Quản lý Kho","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Sóng Thần (Kerry)","Giám Sát An Toàn, Sức Khỏe Và Môi Trường","Ambient FMCG","Chuỗi Cung ứng",["5B"]],
  ["FMCG Sóng Thần (Kerry)","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Sóng Thần (Kerry)","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Sóng Thần (Kerry)","Nhân viên Lái xe nâng","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Sóng Thần (Kerry)","Nhân viên Vận hành Kho","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Sóng Thần (TBS)","Giám Sát Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["4C"]],
  ["FMCG Sóng Thần (TBS)","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Sóng Thần (TBS)","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Sóng Thần (TBS)","Chuyên viên Quản lý Kho Cấp cao","Ambient FMCG","Chuỗi Cung ứng",["5C","5B"]],
  ["FMCG Đồng Nai 2","Giám Sát kho","Ambient FMCG","Chuỗi Cung ứng",["4C","4B"]],
  ["FMCG Đồng Nai 2","Giám Sát Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["4C","4B"]],
  ["FMCG Đồng Nai 2","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Đồng Nai 2","Chuyên viên Quản lý Kho","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Đồng Nai 2","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Đồng Nai 2","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Đồng Nai 2","Nhân viên Vận hành Kho","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Đồng Nai 2","Nhân viên Lái xe nâng","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Đồng Nai (Net)","Giám Sát kho","Ambient FMCG","Chuỗi Cung ứng",["4C","4B"]],
  ["FMCG Đồng Nai (Net)","Giám Sát Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["4C","4B"]],
  ["FMCG Đồng Nai (Net)","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Đồng Nai (Net)","Chuyên viên Quản lý Kho","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Đồng Nai (Net)","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Đồng Nai (Net)","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Đồng Nai (Net)","Nhân viên Vận hành Kho","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Đồng Nai (Net)","Nhân viên Lái xe nâng","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Tân Bình","Phó Trưởng Bộ Phận Kho","Ambient FMCG","Chuỗi Cung ứng",["4A"]],
  ["FMCG Tân Bình","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Tân Bình","Chuyên viên Quản lý Kho","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Tân Bình","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Tân Bình","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Tân Bình","Nhân viên Vận hành Kho","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Tân Bình","Nhân viên Lái xe nâng","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Hậu Giang","Trưởng phòng Quản lý Kho vận","Ambient FMCG","Chuỗi Cung ứng",["3C"]],
  ["FMCG Hậu Giang","Phó Trưởng Bộ Phận Kho","Ambient FMCG","Chuỗi Cung ứng",["4A"]],
  ["FMCG Hậu Giang","Giám Sát kho","Ambient FMCG","Chuỗi Cung ứng",["4C"]],
  ["FMCG Hậu Giang","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Hậu Giang","Chuyên viên Quản lý Kho","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Hậu Giang","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Hậu Giang","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Hậu Giang","Nhân viên Vận hành Kho","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Hậu Giang","Nhân viên Lái xe nâng","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Bình Thuận","Phó Trưởng Bộ Phận Kho Vận","Ambient FMCG","Chuỗi Cung ứng",["4A"]],
  ["FMCG Bình Thuận","Phó Trưởng BP Kiểm Soát Số Liệu Kho Vận","Ambient FMCG","Chuỗi Cung ứng",["4A"]],
  ["FMCG Bình Thuận","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Bình Thuận","Chuyên viên Quản lý Kho","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Bình Thuận","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Bình Thuận","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Bình Thuận","Nhân viên Vận hành Kho","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Bình Thuận","Nhân viên Lái xe","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Bình Thuận","Nhân viên Lái xe nâng","Ambient FMCG","Chuỗi Cung ứng",["6B"]],
  ["FMCG Đà Nẵng","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Đà Nẵng","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Đà Nẵng","Nhân viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["FMCG Đà Nẵng","Trưởng kho","Ambient FMCG","Chuỗi Cung ứng",["4A"]],
  ["FMCG Phú Yên","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Quang Hanh","Chuyên viên Kiểm soát Số liệu Kho vận","Ambient FMCG","Chuỗi Cung ứng",["5C"]],
  ["FMCG Quang Hanh","Thủ Kho","Ambient FMCG","Chuỗi Cung ứng",["6A"]],
  ["Coolchain Hà Nam","Nhân viên Quản lý Kho","Coolchain","Chuỗi Cung ứng",["5C"]],
  ["Coolchain Hà Nam","Chuyên viên Điều phối Kho vận","Coolchain","Chuỗi Cung ứng",["5A"]],
  ["Coolchain Hà Nam","Phó Trưởng Bộ Phận Kho","Coolchain","Chuỗi Cung ứng",["4A"]],
  ["Coolchain 3FF","Công nhân Kho","Coolchain","Chuỗi Cung ứng",["6B"]],
  ["Coolchain 3FF","Nhân viên Quản lý Kho","Coolchain","Chuỗi Cung ứng",["5C"]],
  ["Coolchain HCM","Chuyên viên Điều phối Giao vận","Coolchain","Chuỗi Cung ứng",["5C"]],
  ["Head Office - HN","Chuyên Viên Tối Ưu Vận Hành","Transformation","Khối Văn phòng",["4C"]],
  ["Head Office - HN","Trưởng phòng Tối ưu Vận hành","Transformation","Khối Văn phòng",["3A"]],
  ["Head Office - HN","Trưởng phòng Phát triển Sản phẩm","Transformation","Khối Văn phòng",["3A"]],
  ["Head Office - HN","Giám Sát Phát Triển Sản Phẩm","Transformation","Khối Văn phòng",["4A"]],
  ["Head Office - HN","Phó Phòng Phân tích Hiệu suất Kho vận","Transformation","Khối Văn phòng",["4A"]],
  ["Head Office","Trưởng phòng An toàn Sức khỏe và Môi trường","Transformation","Khối Văn phòng",["3B"]],
  ["Head Office","Giám sát mua hàng","MPO","Khối Văn phòng",["4B"]],
  ["Head Office","Chuyên viên Mua hàng Cấp cao","MPO","Khối Văn phòng",["5A"]],
  ["Head Office","Thực tập sinh mua hàng","MPO","Khối Văn phòng",["6C"]],
  ["Head Office","Chuyên viên hành chính","Administration","Khối Văn phòng",["5A","5B"]],
  ["Head Office","Giám Sát Hoạch định Nguồn lực Thuê Ngoài","HR","Khối Văn phòng",["4B"]],
  ["Head Office","Giám Sát Phân tích Dữ liệu Nhân sự","HR","Khối Văn phòng",["4B","4A"]],
  ["Head Office","Chuyên viên Tiền lương & Phúc lợi","HR","Khối Văn phòng",["5A"]],
  ["Head Office","Giám sát Tiền lương & Phúc lợi","HR","Khối Văn phòng",["4C"]],
  ["Head Office","Phó phòng Tiền lương & Phúc lợi","HR","Khối Văn phòng",["4A"]],
  ["Head Office","Chuyên Viên Đối tác Nhân sự","HR","Khối Văn phòng",["4A"]],
  ["Head Office","Chuyên viên Tuyển dụng","HR","Khối Văn phòng",["5A"]],
  ["Head Office","Chuyên Viên Đào tạo","HR","Khối Văn phòng",["5A","4C"]],
  ["Head Office","Chuyên viên Truyền thông Nội bộ","HR","Khối Văn phòng",["4B","4C"]],
  ["Head Office","Trưởng Phòng Đào tạo và Phát triển Tổ chức","HR","Khối Văn phòng",["3C"]],
  ["Head Office","Giám sát Tài chính","Finance","Khối Văn phòng",["4C","4B"]],
  ["Head Office","Chuyên Viên Kiểm soát thanh quyết toán","Finance","Khối Văn phòng",["5A"]],
  ["Head Office","Trưởng phòng Tài chính","Finance","Khối Văn phòng",["4A","3C"]],
  ["Head Office","Chuyên viên Phân tích Hiệu suất Vận tải","Transportation","Khối Văn phòng",["4B","5A"]],
  ["Head Office","Chuyên viên Điều phối Giao vận","Transportation","Khối Văn phòng",["5B"]],
  ["Head Office","Trưởng phòng Pháp chế","Legal","Khối Văn phòng",["3C"]],
  ["Head Office","Chuyên viên Pháp chế","Legal","Khối Văn phòng",["5A","4C"]],
  ["Head Office","Giám Sát An Toàn Sức Khỏe Và Môi Trường","Transformation","Khối Văn phòng",["4B"]],
  ["Head Office","Thực tập sinh vận hành","Ambient FMCG","Khối Văn phòng",["6C"]],
  ["Head Office","Business Intelligence & Performance Manager","HR","Khối Văn phòng",["3C"]],
  ["Head Office","Trưởng phòng Kế Hoạch Kho Vận","Ambient FMCG","Khối Văn phòng",["3C"]],
  ["Head Office","Giám Sát Phân tích Hiệu suất Kho vận","Ambient FMCG","Khối Văn phòng",["4C"]],
  ["Head Office","Chuyên viên Kế toán","Finance","Khối Văn phòng",["5A"]],
  ["Head Office","Cộng tác viên nhân sự","HR","Khối Văn phòng",["5C"]],
  ["Head Office","Giám sát Quản trị Cơ sở Dữ liệu","IT","Khối Văn phòng",["4C"]]];

/** Positions that appear in Hiring Operation but not in the original Drop-list. */
export const OPERATION_EXTRA_POSITIONS: string[] = [
  "Nhân viên Kho Pick/Pack",
  "Nhân viên Kho Fix",
  "Nhân viên lái xe nâng Reachtruck",
  "Nhân viên Lái xe nâng Forklift",
  "Nhân viên lái xe nâng Readtruck",
  "Phó Trưởng Bộ Phận Kho Vận",
  "CV Kiểm Soát Số Liệu Kho Vận Cấp Cao",
  "Giám Sát An Toàn, Sức Khỏe Và Môi Trường",
  "Trưởng Bộ Phận Quản Lý Kho Vận Cấp Cao",
  "Phó Trưởng BP Kiểm Soát Số Liệu Kho Vận",
  "Giám Sát Kiểm soát Số liệu Kho vận",
  "CV An Toàn, Sức Khỏe, Môi Trường",
  "Trưởng Bộ Phận Trung Tâm Phân Phối",
  "CV An Toàn, Sức Khỏe, Môi Trường Cấp Cao",
  "Trưởng phòng Quản lý Kho vận",
  "Nhân viên Lái xe",
  "Giám Sát Phân tích Hiệu suất Kho vận"
];

const norm = (s: string) => (s || '').normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
const normSite = (s: string) => norm(renameSite(s || ''));
const key = (site: string, position: string) => normSite(site) + '||' + norm(position);

const MAP = new Map<string, PositionInfo>(POSITION_ROWS.map(([s, p, d, u, r]) => [key(s, p), { dept: d, unit: u, ranks: r }]));

/** Counts, most frequent first. */
function rank<T>(items: T[]): T[] {
  const c = new Map<T, number>();
  for (const x of items) c.set(x, (c.get(x) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1]).map((e) => e[0]);
}

// Principle 1 — the SITE decides Unit and Dept (when one Dept covers >= 60% of the site's rows;
// Head Office mixes many Depts, so there the POSITION decides the Dept).
const SITE = new Map<string, { unit: string; dept: string }>();
for (const site of new Set(POSITION_ROWS.map((r) => norm(r[0])))) {
  const rows = POSITION_ROWS.filter((r) => norm(r[0]) === site);
  const top = rank(rows.map((r) => r[2]))[0];
  const share = rows.filter((r) => r[2] === top).length / rows.length;
  SITE.set(site, { unit: rows[0][3], dept: share >= 0.6 ? top : '' });
}

// Principle 2 — the POSITION decides Rank (same rank at almost every site; when sites differ, the rank used by
// most rows comes first and the others are still offered) and, for Head Office positions, the Dept.
const POS = new Map<string, { ranks: string[]; dept: string }>();
for (const position of new Set(POSITION_ROWS.map((r) => norm(r[1])))) {
  const rows = POSITION_ROWS.filter((r) => norm(r[1]) === position);
  const ranks = rank(rows.flatMap((r) => r[4]));
  const depts = new Set(rows.map((r) => r[2]));
  POS.set(position, { ranks, dept: depts.size === 1 ? [...depts][0] : '' });
}

/** Sites with no row in Hiring Operation: every Retail site is Ambient Retail, every FMCG site is Ambient FMCG, Coolchain sites are Coolchain. */
function siteByName(site: string): { unit: string; dept: string } | undefined {
  const n = normSite(site);
  if (n.startsWith('retail ')) return { unit: 'Chuỗi Cung ứng', dept: 'Ambient Retail' };
  if (n.startsWith('fmcg ')) return { unit: 'Chuỗi Cung ứng', dept: 'Ambient FMCG' };
  if (n.startsWith('coolchain')) return { unit: 'Chuỗi Cung ứng', dept: 'Coolchain' };
  if (n.startsWith('head office')) return { unit: 'Khối Văn phòng', dept: '' };
  return undefined;
}

export type PositionLookup = PositionInfo & { exact: boolean; /** Lấy từ bảng FFM, không có trong Hiring Operation. */ fromFfm?: boolean };

/**
 * Fills Unit, Dept and Rank from a Site and/or Position.
 * 1) The (Site, Position) pair is in Hiring Operation: use it as is (exact = true).
 * 2) The pair has a row on the FFM board (registered by the web): use its Unit and Rank (exact = true, fromFfm = true).
 * 3) Otherwise derive it: Site gives Unit and Dept, Position gives Rank (and Dept for Head Office) (exact = false).
 * Returns null when neither the Site nor the Position is known.
 */
export function lookupPositionInfo(site: string, position: string): PositionLookup | null {
  const normPos = normalizePosition(position);
  const exact = site && normPos ? MAP.get(key(site, normPos)) : undefined;
  if (exact) return { ...exact, exact: true };
  const s = site ? SITE.get(normSite(site)) ?? siteByName(site) : undefined;
  const p = normPos ? POS.get(norm(normPos)) : undefined;
  const f = site && normPos ? sitePositionInfo(site, normPos) : undefined;
  if (f) return { dept: f.dept || s?.dept || p?.dept || '', unit: s?.unit || '', ranks: f.ranks.length ? f.ranks : p?.ranks || [], exact: true, fromFfm: true };
  if (!s && !p) return null;
  return { dept: s?.dept || p?.dept || '', unit: s?.unit || '', ranks: p?.ranks || [], exact: false };
}

/**
 * Form ứng viên có khóa ô Rank không. Kho: vị trí chỉ có một rank thì khóa.
 * Khối Văn phòng (Head Office): luôn mở, rank trong bảng chỉ là gợi ý điền sẵn.
 */
export function isRankLocked(site: string, position: string): boolean {
  const info = lookupPositionInfo(site, position);
  if (!info || info.fromFfm || info.ranks.length !== 1) return false;
  const unit = info.unit || positionGroupLabel(position);
  return unit !== 'Khối Văn phòng';
}

/** Ranks from lowest (6C) to highest (2A): a larger number is a lower level; within a number C < B < A. */
export const RANK_LOW_TO_HIGH = ['6C', '6B', '6A', '5C', '5B', '5A', '4C', '4B', '4A', '3C', '3B', '3A', '2C', '2B', '2A'];

/** 0 = Chuỗi Cung ứng (any Retail / FMCG / Coolchain site), 1 = Khối Văn phòng (Head Office only, and every position not in Hiring Operation). */
function positionGroup(position: string): number {
  const p = norm(normalizePosition(position));
  const units = new Set(POSITION_ROWS.filter((r) => norm(r[1]) === p).map((r) => r[3]));
  if (!units.size) return ffmPositionInfo(position)?.warehouse ? 0 : 1;
  return units.has('Chuỗi Cung ứng') ? 0 : 1;
}

/** Heading shown above a position in the dropdown. */
export const POSITION_GROUP_LABELS = ['Chuỗi Cung ứng', 'Khối Văn phòng'];
export const positionGroupLabel = (position: string): string => POSITION_GROUP_LABELS[positionGroup(position)];

/** Positions ordered: Chuỗi Cung ứng, then Khối Văn phòng (including positions missing from Hiring Operation, which have no rank and come last); each from low rank to high rank, then A-Z. */
export function sortPositions(list: string[]): string[] {
  const keyOf = (p: string) => {
    const r = POS.get(norm(normalizePosition(p)))?.ranks[0] ?? ffmPositionInfo(p)?.ranks[0];
    const i = r ? RANK_LOW_TO_HIGH.indexOf(r) : -1;
    return [positionGroup(p), i < 0 ? 99 : i] as const;
  };
  const keys = new Map(list.map((p) => [p, keyOf(p)]));
  return [...list].sort((a, b) => {
    const ka = keys.get(a)!, kb = keys.get(b)!;
    return ka[0] - kb[0] || ka[1] - kb[1] || a.localeCompare(b, 'vi');
  });
}

/** Sites that have at least one entry for this position (empty when the position is unknown). */
export function sitesForPosition(position: string): string[] {
  const p = norm(normalizePosition(position));
  return POSITION_ROWS.filter((r) => norm(r[1]) === p).map((r) => r[0]);
}
