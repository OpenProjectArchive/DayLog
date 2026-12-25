/* eslint-disable @typescript-eslint/no-require-imports -- Metro turns these into asset addresses */
/** Subset WOFF2 files: about 270 KB per weight instead of 1.5 MB. */
export const fontAssets = {
  'Pretendard-Regular': require('../../assets/fonts/Pretendard-Regular.subset.woff2'),
  'Pretendard-Medium': require('../../assets/fonts/Pretendard-Medium.subset.woff2'),
  'Pretendard-SemiBold': require('../../assets/fonts/Pretendard-SemiBold.subset.woff2'),
  'Pretendard-Bold': require('../../assets/fonts/Pretendard-Bold.subset.woff2'),
};
