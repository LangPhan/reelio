import type {
  PresenterConfig,
  PresenterProfile,
  ProductCategory,
  VideoProject,
} from '../types/studio';

export const STUDIO_MEDIA_ASSETS = {
  earbudsHero: '/src/assets/images/scene_earbuds_hero_1796048880066.jpg',
  earbudsDetail: '/src/assets/images/scene_earbuds_detail_1796048880764.jpg',
  skincareSerum: '/src/assets/images/scene_skincare_serum_1796048881386.jpg',
  miniBlender: '/src/assets/images/scene_mini_blender_1796048883473.jpg',
  fashionSneaker: '/src/assets/images/scene_fashion_sneaker_1796048882905.jpg',
  reviewerLinh: '/src/assets/images/reviewer_linh_beauty_1796396525144.jpg',
  reviewerMinh: '/src/assets/images/reviewer_minh_tech_1796396529472.jpg',
  reviewerHa: '/src/assets/images/reviewer_ha_home_1796396528445.jpg',
} as const;

export const REVIEWER_CHARACTERS: PresenterProfile[] = [
  {
    id: 'minh-tech',
    name: 'Minh Quân',
    roleLabel: 'KOC Công nghệ & Đồ số',
    imageUrl: STUDIO_MEDIA_ASSETS.reviewerMinh,
    promptDescription:
      'a charismatic 27-year-old Vietnamese male tech reviewer in a modern studio desk setup talking directly to the camera with natural hand gestures',
    recommendedVoice: 'Puck',
  },
  {
    id: 'linh-beauty',
    name: 'Linh Chi',
    roleLabel: 'KOC Mỹ phẩm & Lifestyle',
    imageUrl: STUDIO_MEDIA_ASSETS.reviewerLinh,
    promptDescription:
      'a friendly 24-year-old Vietnamese female beauty and lifestyle KOC in a bright apartment studio smiling warmly and presenting the product on camera',
    recommendedVoice: 'Kore',
  },
  {
    id: 'ha-home',
    name: 'Hà My',
    roleLabel: 'Creator Gia dụng & Thời trang',
    imageUrl: STUDIO_MEDIA_ASSETS.reviewerHa,
    promptDescription:
      'a stylish 26-year-old Vietnamese female home and fashion creator in a sunlit minimalist living room enthusiastically reviewing the product',
    recommendedVoice: 'Zephyr',
  },
];

export function getDefaultPresenterForCategory(category: ProductCategory): PresenterConfig {
  const profile =
    category === 'tech'
      ? REVIEWER_CHARACTERS[0]
      : category === 'beauty'
      ? REVIEWER_CHARACTERS[1]
      : REVIEWER_CHARACTERS[2];
  return {
    characterId: profile.id,
    name: profile.name,
    roleLabel: profile.roleLabel,
    imageUrl: profile.imageUrl,
    promptDescription: profile.promptDescription,
    layout: 'split_host',
  };
}

export function getCategoryFallbackImages(category: ProductCategory): string[] {
  switch (category) {
    case 'beauty':
      return [
        STUDIO_MEDIA_ASSETS.skincareSerum,
        STUDIO_MEDIA_ASSETS.miniBlender,
        STUDIO_MEDIA_ASSETS.skincareSerum,
        STUDIO_MEDIA_ASSETS.earbudsDetail,
      ];
    case 'home':
      return [
        STUDIO_MEDIA_ASSETS.miniBlender,
        STUDIO_MEDIA_ASSETS.skincareSerum,
        STUDIO_MEDIA_ASSETS.miniBlender,
        STUDIO_MEDIA_ASSETS.earbudsDetail,
      ];
    case 'fashion':
      return [
        STUDIO_MEDIA_ASSETS.fashionSneaker,
        STUDIO_MEDIA_ASSETS.earbudsDetail,
        STUDIO_MEDIA_ASSETS.fashionSneaker,
        STUDIO_MEDIA_ASSETS.earbudsHero,
      ];
    case 'tech':
    default:
      return [
        STUDIO_MEDIA_ASSETS.earbudsHero,
        STUDIO_MEDIA_ASSETS.earbudsDetail,
        STUDIO_MEDIA_ASSETS.earbudsHero,
        STUDIO_MEDIA_ASSETS.earbudsDetail,
      ];
  }
}

export const DEMO_PROJECTS: VideoProject[] = [
  {
    id: 'demo-earbuds-shopee',
    targetDurationSec: 30,
    tone: 'review_chan_that',
    framework: 'PAS',
    voice: 'Kore',
    music: 'lofi_chill',
    showSubtitles: true,
    showPriceOverlay: true,
    presenter: {
      characterId: REVIEWER_CHARACTERS[0].id,
      name: REVIEWER_CHARACTERS[0].name,
      roleLabel: REVIEWER_CHARACTERS[0].roleLabel,
      imageUrl: REVIEWER_CHARACTERS[0].imageUrl,
      promptDescription: REVIEWER_CHARACTERS[0].promptDescription,
      layout: 'split_host',
    },
    voiceoverStatus: 'idle',
    createdAt: '2026-11-30T06:00:00.000Z',
    product: {
      name: 'Tai Nghe Bluetooth Chống Ồn Chủ Động Lyra ANC Pro',
      brand: 'Lyra Audio Mall',
      platform: 'shopee',
      sourceUrl: 'https://shopee.vn/Tai-Nghe-Bluetooth-Chong-On-Chu-Dong-Lyra-ANC-Pro-i.291847.99182734',
      affiliateUrl: 'https://s.shopee.vn/LyraANCProDeal',
      category: 'tech',
      priceText: '489.000đ',
      originalPriceText: '790.000đ',
      commissionRateText: 'Hoa hồng 12%',
      ratingText: '4.9 ★',
      soldText: 'Đã bán 12,4k',
      highlights: [
        'Chống ồn chủ động ANC 42dB lọc tạp âm quán cà phê',
        'Thời lượng pin 36 giờ kèm hộp sạc nhanh USB-C',
        'Trọng lượng siêu nhẹ 4.2g đeo cả ngày không đau tai',
      ],
      ctaText: 'Săn deal Shopee Mall góc trái',
      imageUrls: [STUDIO_MEDIA_ASSETS.earbudsHero, STUDIO_MEDIA_ASSETS.earbudsDetail],
    },
    hookVariants: [
      {
        id: 'hook-1',
        styleLabel: 'Nỗi đau & Bất ngờ (PAS)',
        headline: 'Chống ồn 42dB dưới 500k?',
        narration:
          'Dưới 500 nghìn mà chống ồn chủ động 42dB, liệu chiếc tai nghe đang hot trên Shopee Mall này có thật sự ngon?',
      },
      {
        id: 'hook-2',
        styleLabel: 'Săn Sale Thực Tế (AIDA)',
        headline: 'Đừng mua tai nghe 2 triệu vội!',
        narration:
          'Khoan xuống tiền mua tai nghe tiền triệu nếu bạn chưa thử qua mẫu Lyra ANC Pro giá chỉ hơn 400 cành này.',
      },
      {
        id: 'hook-3',
        styleLabel: 'Trải Nghiệm Quán Cà Phê',
        headline: 'Bật ANC lên là tắt tiếng ồn',
        narration:
          'Ngồi làm việc giữa quán cà phê đông nghẹt mà chỉ cần đeo em này vào là yên tĩnh hoàn toàn.',
      },
    ],
    activeHookId: 'hook-1',
    affiliateSeo: {
      targetAudience: 'Sinh viên, dân văn phòng hay làm việc ở quán cà phê cần tai nghe chống ồn giá dưới 500k',
      keySellingAngle: 'Chống ồn chủ động 42dB + Pin 36 giờ vượt trội trong tầm giá 489k chính hãng Shopee Mall',
      caption:
        'Test thực tế chiếc tai nghe chống ồn ANC 42dB dưới 500k đang bán hơn 12,4k lượt trên Shopee Mall. Hộp sạc titan cầm cực đầm tay, đeo êm không đau tai và pin trụ cả tuần làm việc.',
      hashtags: [
        '#ShopeeAffiliate',
        '#ReviewCongNghe',
        '#TaiNgheBluetooth',
        '#ShopeeHaul',
        '#SanSaleShopee',
        '#ReviewChanThat',
      ],
      pinnedComment: 'Link chính hãng Shopee Mall đang giảm 38% + mã Freeship tại đây nha: https://s.shopee.vn/LyraANCProDeal',
    },
    scenes: [
      {
        id: 'sc-1',
        label: 'Hook 3s',
        headline: 'Chống ồn 42dB dưới 500k?',
        narration:
          'Dưới 500 nghìn mà chống ồn chủ động 42dB, liệu chiếc tai nghe đang hot trên Shopee Mall này có thật sự ngon?',
        callout: 'ANC 42dB · Shopee Mall',
        durationSec: 6.0,
        motion: 'zoom_in',
        imageUrl: STUDIO_MEDIA_ASSETS.earbudsHero,
      },
      {
        id: 'sc-2',
        label: 'Thiết kế',
        headline: 'Vỏ nhám Titan chống vân tay',
        narration:
          'Điểm cộng đầu tiên là hộp sạc phủ nhám màu titan cầm cực kỳ đầm tay, mở nắp kết nối Bluetooth 5.4 trong đúng một giây.',
        callout: 'Bluetooth 5.4 · Sạc USB-C',
        durationSec: 8.0,
        motion: 'pan_left',
        imageUrl: STUDIO_MEDIA_ASSETS.earbudsDetail,
      },
      {
        id: 'sc-3',
        label: 'Trải nghiệm',
        headline: 'Test thực tế tại quán cà phê',
        narration:
          'Mình test đeo ngồi làm việc ngoài quán đông người: bật ANC lên là tiếng ồn dịu xuống hẳn, bass chắc và pin trụ tới 36 tiếng.',
        callout: 'Pin 36 giờ · Siêu nhẹ 4.2g',
        durationSec: 9.5,
        motion: 'spotlight',
        imageUrl: STUDIO_MEDIA_ASSETS.earbudsHero,
      },
      {
        id: 'sc-4',
        label: 'Chốt đơn',
        headline: 'Đang giảm 38% hôm nay',
        narration:
          'Tầm giá 489 nghìn kèm bảo hành chính hãng 12 tháng thì quá đáng tiền. Mình gắn link Shopee Mall ngay góc trái cho bạn săn nhé.',
        callout: 'Chỉ 489.000đ · Bảo hành 12T',
        durationSec: 6.5,
        motion: 'zoom_out',
        imageUrl: STUDIO_MEDIA_ASSETS.earbudsDetail,
      },
    ],
  },
  {
    id: 'demo-serum-tiktok',
    targetDurationSec: 20,
    tone: 'unboxing_sang_trong',
    framework: 'HOOK_STORY_OFFER',
    voice: 'Zephyr',
    music: 'lofi_chill',
    showSubtitles: true,
    showPriceOverlay: true,
    presenter: {
      characterId: REVIEWER_CHARACTERS[1].id,
      name: REVIEWER_CHARACTERS[1].name,
      roleLabel: REVIEWER_CHARACTERS[1].roleLabel,
      imageUrl: REVIEWER_CHARACTERS[1].imageUrl,
      promptDescription: REVIEWER_CHARACTERS[1].promptDescription,
      layout: 'split_host',
    },
    voiceoverStatus: 'idle',
    createdAt: '2026-11-30T05:30:00.000Z',
    product: {
      name: 'Serum Vitamin C 15% GlowLab Sáng Da Mờ Thâm',
      brand: 'GlowLab Official',
      platform: 'tiktok',
      sourceUrl: 'https://shop.tiktok.com/view/product/17301984712239',
      affiliateUrl: 'https://vt.tiktok.com/ZSYGlowLabC15/',
      category: 'beauty',
      priceText: '269.000đ',
      originalPriceText: '380.000đ',
      commissionRateText: 'Hoa hồng 15%',
      ratingText: '4.9 ★',
      soldText: 'Đã bán 28,1k',
      highlights: [
        '15% Vitamin C nguyên chất kết hợp Ferulic Acid chống oxy hóa',
        'Kết cấu lỏng nhẹ thấm nhanh trong 10 giây, không bết dính',
        'Chai thủy tinh hổ phách bảo vệ tinh chất bền màu',
      ],
      ctaText: 'Bấm giỏ hàng vàng TikTok Shop',
      imageUrls: [STUDIO_MEDIA_ASSETS.skincareSerum],
    },
    hookVariants: [
      {
        id: 'sr-hook-1',
        styleLabel: 'Chân ái team thức khuya',
        headline: 'Da xỉn màu sau 14 ngày?',
        narration:
          'Chân ái cho team thức khuya da xỉn màu đây rồi, lọ Serum Vitamin C 15% bán hơn 28 nghìn lượt trên TikTok Shop.',
      },
      {
        id: 'sr-hook-2',
        styleLabel: 'Giải quyết nỗi lo bết dính',
        headline: 'Vitamin C thấm trong 10 giây',
        narration:
          'Ai sợ dùng Vitamin C bị vàng da hay bết dính buổi sáng thì nhất định phải thử kết cấu của lọ GlowLab này.',
      },
      {
        id: 'sr-hook-3',
        styleLabel: 'Bằng chứng xã hội 28k lượt bán',
        headline: 'Vì sao bán hơn 28.000 lọ?',
        narration:
          'Có lý do mà lọ Serum Vitamin C 15% này liên tục cháy hàng trên TikTok Shop suốt 3 tháng qua.',
      },
    ],
    activeHookId: 'sr-hook-1',
    affiliateSeo: {
      targetAudience: 'Nữ 18–32 tuổi thức khuya, da xỉn màu hoặc có thâm mụn mới cần serum sáng da giá hợp lý',
      keySellingAngle: 'Công thức 15% Vitamin C + Ferulic Acid thấm khô trong 10 giây, không châm chích',
      caption:
        'Lọ Serum Vitamin C 15% cứu tinh cho làn da thức khuya xỉn màu. Thấm cực nhanh chỉ 10 giây, thoa dưới kem chống nắng buổi sáng giúp da căng bóng rạng rỡ.',
      hashtags: [
        '#TikTokShopAffiliate',
        '#SkincareRoutine',
        '#SerumVitaminC',
        '#ReviewLamDep',
        '#GlowLab',
      ],
      pinnedComment: 'Mình để sẵn deal giảm còn 269k + Freeship trong giỏ hàng vàng góc trái màn hình nhé!',
    },
    scenes: [
      {
        id: 'sr-1',
        label: 'Hook',
        headline: 'Da xỉn màu sau 14 ngày?',
        narration:
          'Chân ái cho team thức khuya da xỉn màu đây rồi, lọ Serum Vitamin C 15% bán hơn 28 nghìn lượt trên TikTok Shop.',
        callout: 'Vitamin C 15% + Ferulic',
        durationSec: 5.0,
        motion: 'zoom_in',
        imageUrl: STUDIO_MEDIA_ASSETS.skincareSerum,
      },
      {
        id: 'sr-2',
        label: 'Kết cấu',
        headline: 'Thấm nhanh không bết dính',
        narration:
          'Tinh chất lỏng trong veo, thoa lên da đúng 10 giây là khô ráo hoàn toàn, dùng buổi sáng trước kem chống nắng cực kỳ mướt.',
        callout: 'Thấm nhanh 10 giây',
        durationSec: 5.5,
        motion: 'pan_right',
        imageUrl: STUDIO_MEDIA_ASSETS.skincareSerum,
      },
      {
        id: 'sr-3',
        label: 'Hiệu quả',
        headline: 'Đều màu và căng bóng hơn',
        narration:
          'Sau hai tuần các vết thâm mụn mới mờ đi rõ rệt, bề mặt da sáng khỏe hơn mà không hề châm chích.',
        callout: 'An toàn da nhạy cảm',
        durationSec: 5.0,
        motion: 'spotlight',
        imageUrl: STUDIO_MEDIA_ASSETS.skincareSerum,
      },
      {
        id: 'sr-4',
        label: 'CTA',
        headline: 'Deal độc quyền TikTok Shop',
        narration:
          'Hôm nay đang có mã giảm còn 269 nghìn trong giỏ hàng vàng góc trái, các bạn tranh thủ chốt ngay nhé.',
        callout: '269.000đ · Freeship',
        durationSec: 4.5,
        motion: 'zoom_out',
        imageUrl: STUDIO_MEDIA_ASSETS.skincareSerum,
      },
    ],
  },
  {
    id: 'demo-blender-shopee',
    targetDurationSec: 30,
    tone: 'san_sale_nhanh',
    framework: 'AIDA',
    voice: 'Puck',
    music: 'upbeat_shop',
    showSubtitles: true,
    showPriceOverlay: true,
    presenter: {
      characterId: REVIEWER_CHARACTERS[2].id,
      name: REVIEWER_CHARACTERS[2].name,
      roleLabel: REVIEWER_CHARACTERS[2].roleLabel,
      imageUrl: REVIEWER_CHARACTERS[2].imageUrl,
      promptDescription: REVIEWER_CHARACTERS[2].promptDescription,
      layout: 'split_host',
    },
    voiceoverStatus: 'idle',
    createdAt: '2026-11-30T05:00:00.000Z',
    product: {
      name: 'Máy Xay Sinh Tố Cầm Tay Không Dây BlendGo Mini 6 Lưỡi',
      brand: 'BlendGo Home',
      platform: 'shopee',
      sourceUrl: 'https://shopee.vn/May-Xay-Sinh-To-Cam-Tay-Khong-Day-BlendGo-Mini-6-Luoi-i.88421.7731920',
      affiliateUrl: 'https://s.shopee.vn/BlendGoMini6Luoi',
      category: 'home',
      priceText: '245.000đ',
      originalPriceText: '399.000đ',
      commissionRateText: 'Hoa hồng 14%',
      ratingText: '4.8 ★',
      soldText: 'Đã bán 9,6k',
      highlights: [
        '6 lưỡi dao thép không gỉ 304 xay nhuyễn cả đá viên nhỏ',
        'Pin 4000mAh sạc Type-C xay được 15 ly mỗi lần sạc',
        'Cối thủy tinh Borosilicate 420ml dễ vệ sinh tự động',
      ],
      ctaText: 'Mua ngay tại giỏ hàng Shopee',
      imageUrls: [STUDIO_MEDIA_ASSETS.miniBlender],
    },
    hookVariants: [
      {
        id: 'bl-hook-1',
        styleLabel: 'Tiện lợi cho dân văn phòng',
        headline: '30 giây có ngay ly sinh tố',
        narration:
          'Dân văn phòng muốn uống sinh tố tươi mỗi sáng mà lười rửa máy to thì xem ngay em máy xay không dây BlendGo này.',
      },
      {
        id: 'bl-hook-2',
        styleLabel: 'Test sức mạnh xay đá',
        headline: 'Máy mini mà xay vỡ cả đá bi?',
        narration:
          'Không ngờ một chiếc máy xay cầm tay chỉ hơn 200 nghìn lại xay nhuyễn mịn cả đá viên trong đúng 30 giây.',
      },
    ],
    activeHookId: 'bl-hook-1',
    affiliateSeo: {
      targetAudience: 'Nhân viên văn phòng, người tập gym, mẹ bỉm cần máy xay gọn nhẹ mang đi làm',
      keySellingAngle: '6 lưỡi dao thép 304 xay nhuyễn đá bi + Pin Type-C 15 lần xay chỉ 245k',
      caption:
        'Chỉ 30 giây mỗi sáng có ngay ly sinh tố xoài dâu tươi mát mang đi làm. Máy xay không dây BlendGo 6 lưỡi inox 304 xay khỏe, tự sục rửa cực nhàn.',
      hashtags: ['#ShopeeAffiliate', '#GiaDungThongMinh', '#MayXaySinhToMini', '#HealthyLife', '#ShopeeVideo'],
      pinnedComment: 'Link Flash Sale 245k chính hãng Shopee ở đây nha mọi người: https://s.shopee.vn/BlendGoMini6Luoi',
    },
    scenes: [
      {
        id: 'bl-1',
        label: 'Hook',
        headline: '30 giây có ngay ly sinh tố',
        narration:
          'Dân văn phòng muốn uống sinh tố tươi mỗi sáng mà lười rửa máy to thì xem ngay em máy xay không dây BlendGo này.',
        callout: 'Xay nhuyễn trong 30 giây',
        durationSec: 6.5,
        motion: 'zoom_in',
        imageUrl: STUDIO_MEDIA_ASSETS.miniBlender,
      },
      {
        id: 'bl-2',
        label: 'Công suất',
        headline: '6 lưỡi thép 304 xay đá mịn',
        narration:
          'Đừng nhìn nhỏ mà coi thường, 6 lưỡi dao thép 304 quay cực khỏe, cho xoài, dâu tây và đá bi vào xoay 30 giây là sánh mịn.',
        callout: '6 lưỡi Inox 304',
        durationSec: 8.5,
        motion: 'pan_left',
        imageUrl: STUDIO_MEDIA_ASSETS.miniBlender,
      },
      {
        id: 'bl-3',
        label: 'Tiện lợi',
        headline: 'Sạc Type-C mang đi mọi nơi',
        narration:
          'Một lần sạc đầy dùng được tới 15 lần xay, rửa máy chỉ cần đổ nước vào nhấn nút tự làm sạch cực gọn.',
        callout: 'Pin 4000mAh · 15 lần xay',
        durationSec: 8.0,
        motion: 'spotlight',
        imageUrl: STUDIO_MEDIA_ASSETS.miniBlender,
      },
      {
        id: 'bl-4',
        label: 'Chốt đơn',
        headline: 'Flash Sale chỉ 245.000đ',
        narration:
          'Giá Flash Sale hôm nay chỉ 245 nghìn, tặng kèm dây đeo silicon tiện lợi. Nhấn link Shopee bên dưới đặt liền tay nha.',
        callout: 'Flash Sale 245.000đ',
        durationSec: 7.0,
        motion: 'zoom_out',
        imageUrl: STUDIO_MEDIA_ASSETS.miniBlender,
      },
    ],
  },
  {
    id: 'demo-sneaker-tiktok',
    targetDurationSec: 45,
    tone: 'so_sanh_chuyen_sau',
    framework: 'PAS',
    voice: 'Fenrir',
    music: 'minimal_tech',
    showSubtitles: true,
    showPriceOverlay: true,
    presenter: {
      characterId: REVIEWER_CHARACTERS[0].id,
      name: REVIEWER_CHARACTERS[0].name,
      roleLabel: REVIEWER_CHARACTERS[0].roleLabel,
      imageUrl: REVIEWER_CHARACTERS[0].imageUrl,
      promptDescription: REVIEWER_CHARACTERS[0].promptDescription,
      layout: 'split_host',
    },
    voiceoverStatus: 'idle',
    createdAt: '2026-11-30T04:15:00.000Z',
    product: {
      name: 'Giày Chạy Bộ Nam Nữ AeroKnit Cloud Đế Phylon Siêu Nhẹ',
      brand: 'AeroStep Studio',
      platform: 'tiktok',
      sourceUrl: 'https://vt.tiktok.com/ZSYAeroKnitCloud/',
      affiliateUrl: 'https://vt.tiktok.com/ZSYAeroKnitCloud/',
      category: 'fashion',
      priceText: '599.000đ',
      originalPriceText: '890.000đ',
      commissionRateText: 'Hoa hồng 10%',
      ratingText: '4.9 ★',
      soldText: 'Đã bán 6,8k',
      highlights: [
        'Thân giày dệt AeroKnit thoáng khí hai chiều không hầm chân',
        'Đế Phylon kép đàn hồi cao, trọng lượng chỉ 215g mỗi chiếc',
        'Phối màu Kem - Than chì dễ phối đồ đi làm lẫn chạy bộ 5K',
      ],
      ctaText: 'Chọn size trong giỏ hàng TikTok',
      imageUrls: [STUDIO_MEDIA_ASSETS.fashionSneaker],
    },
    hookVariants: [
      {
        id: 'sn-hook-1',
        styleLabel: 'Siêu nhẹ 215g đa năng',
        headline: 'Giày chạy 215g giá dưới 600k',
        narration:
          'Nếu bạn tìm một đôi giày vừa đi làm lịch sự vừa chạy bộ 5 cây số nhẹ tênh thì AeroKnit Cloud đáng để cân nhắc lắm.',
      },
      {
        id: 'sn-hook-2',
        styleLabel: 'Đau chân khi đi bộ nhiều',
        headline: 'Đi bộ cả ngày không mỏi gót',
        narration:
          'Tạm biệt cảm giác đau gót chân khi phải đứng hay đi bộ cả ngày nhờ bộ đế Phylon kép siêu đàn hồi này.',
      },
    ],
    activeHookId: 'sn-hook-1',
    affiliateSeo: {
      targetAudience: 'Nam nữ yêu thích phong cách tối giản, cần giày nhẹ đi làm kết hợp chạy bộ hằng ngày',
      keySellingAngle: 'Trọng lượng siêu nhẹ 215g + Đế Phylon kép êm chân, hỗ trợ đổi size miễn phí tại nhà',
      caption:
        'Đôi sneaker tối giản nhẹ chỉ 215g vừa phối đồ đi làm lịch sự vừa chạy bộ 5km mỗi chiều cực êm. Vải dệt AeroKnit thoáng khí cả ngày.',
      hashtags: ['#TikTokShop', '#ReviewGiay', '#SneakerVietNam', '#ChayBo', '#OOTD'],
      pinnedComment: 'Bảng size chuẩn + mã giảm còn 599k có sẵn trong giỏ hàng góc trái nhé!',
    },
    scenes: [
      {
        id: 'sn-1',
        label: 'Hook',
        headline: 'Giày chạy 215g giá dưới 600k',
        narration:
          'Nếu bạn tìm một đôi giày vừa đi làm lịch sự vừa chạy bộ 5 cây số nhẹ tênh thì AeroKnit Cloud đáng để cân nhắc lắm.',
        callout: 'Siêu nhẹ 215g',
        durationSec: 9.0,
        motion: 'zoom_in',
        imageUrl: STUDIO_MEDIA_ASSETS.fashionSneaker,
      },
      {
        id: 'sn-2',
        label: 'Chất liệu',
        headline: 'Vải dệt thoáng khí 360 độ',
        narration:
          'Phần upper dệt sợi thoáng khí cực kỳ mịn, ôm gọn cổ chân mà không bị cấn gót ngay từ buổi đầu tiên xỏ vào.',
        callout: 'AeroKnit thoáng khí',
        durationSec: 12.0,
        motion: 'pan_right',
        imageUrl: STUDIO_MEDIA_ASSETS.fashionSneaker,
      },
      {
        id: 'sn-3',
        label: 'Đế giày',
        headline: 'Đệm Phylon êm và bám đường',
        narration:
          'Bộ đế Phylon hai lớp cho độ nảy vừa phải, đi bộ cả ngày dài vẫn rất êm bàn chân, rãnh cao su chống trượt tốt cả khi trời mưa.',
        callout: 'Đế Phylon đàn hồi kép',
        durationSec: 13.0,
        motion: 'spotlight',
        imageUrl: STUDIO_MEDIA_ASSETS.fashionSneaker,
      },
      {
        id: 'sn-4',
        label: 'Tổng kết',
        headline: 'Phối màu tối giản dễ lên đồ',
        narration:
          'Mức giá 599 nghìn hỗ trợ đổi size miễn phí tại nhà trên TikTok Shop. Bạn bấm vào giỏ hàng góc trái chọn đúng size nhé.',
        callout: '599.000đ · Đổi size miễn phí',
        durationSec: 11.0,
        motion: 'zoom_out',
        imageUrl: STUDIO_MEDIA_ASSETS.fashionSneaker,
      },
    ],
  },
];

export const QUICK_SAMPLE_LINKS = [
  {
    label: 'Shopee · Tai nghe Lyra ANC',
    url: DEMO_PROJECTS[0].product.sourceUrl,
    platform: 'shopee' as const,
    projectId: DEMO_PROJECTS[0].id,
  },
  {
    label: 'TikTok Shop · Serum Vitamin C',
    url: DEMO_PROJECTS[1].product.sourceUrl,
    platform: 'tiktok' as const,
    projectId: DEMO_PROJECTS[1].id,
  },
  {
    label: 'Shopee · Máy xay BlendGo',
    url: DEMO_PROJECTS[2].product.sourceUrl,
    platform: 'shopee' as const,
    projectId: DEMO_PROJECTS[2].id,
  },
];
