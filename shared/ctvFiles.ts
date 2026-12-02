/** File hồ sơ CTV (migration 0058): bucket riêng tư "ctv-docs", đường dẫn <id CTV>/<mã>-<tên an toàn>. Kiểm tra file dùng chung shared/interviewFiles.ts. */
import { safeFileName } from './interviewFiles.ts';

export const CTV_BUCKET = 'ctv-docs';

export interface CtvFile {
  id: number;
  freelancer_id: number;
  name: string;
  path: string;
  size: number;
  mime: string;
}

export const ctvStoragePath = (freelancerId: number, uid: string, name: string): string => `${freelancerId}/${uid}-${safeFileName(name)}`;
