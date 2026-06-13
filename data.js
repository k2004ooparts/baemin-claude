// ===================================================================
// 배달의 민족 — Claude Edition · 데이터
// 가게 / 메뉴 / 쿠폰 / 사용자 기본 데이터를 정의합니다.
// ===================================================================

const DATA = (() => {
  const CATEGORIES = [
    { id: "all", label: "전체", emoji: "🍽️" },
    { id: "korean", label: "한식", emoji: "🍚" },
    { id: "snack", label: "분식", emoji: "🍢" },
    { id: "chicken", label: "치킨", emoji: "🍗" },
    { id: "pizza", label: "피자·양식", emoji: "🍕" },
    { id: "chinese", label: "중식", emoji: "🥡" },
    { id: "japanese", label: "일식", emoji: "🍣" },
    { id: "cafe", label: "카페·디저트", emoji: "🍰" },
  ];

  const STORES = [
    {
      id: "store_1",
      name: "민족떡볶이 본점",
      category: "snack",
      emoji: "🌶️",
      tone: "red",
      rating: 4.9,
      reviewCount: 1284,
      deliveryTime: [20, 30],
      deliveryFee: 1500,
      minOrder: 11000,
      address: "서울 송파구 위례성대로 2",
      hours: "11:00 ~ 23:00",
      notice: "리뷰 이벤트 진행 중! 리뷰 약속 시 콜라 서비스 🥤",
      isOpen: true,
    },
    {
      id: "store_2",
      name: "황금올리브 치킨공방",
      category: "chicken",
      emoji: "🍗",
      tone: "amber",
      rating: 4.8,
      reviewCount: 3502,
      deliveryTime: [30, 45],
      deliveryFee: 3000,
      minOrder: 16000,
      address: "서울 송파구 올림픽로 300",
      hours: "14:00 ~ 01:00",
      notice: "주말 주문 폭주! 조금 여유있게 기다려 주세요 🙏",
      isOpen: true,
    },
    {
      id: "store_3",
      name: "할매 손칼국수",
      category: "korean",
      emoji: "🍜",
      tone: "green",
      rating: 4.7,
      reviewCount: 842,
      deliveryTime: [25, 35],
      deliveryFee: 2000,
      minOrder: 12000,
      address: "서울 송파구 백제고분로 17",
      hours: "10:00 ~ 21:00",
      notice: "매일 아침 직접 뽑는 생면을 사용합니다.",
      isOpen: true,
    },
    {
      id: "store_4",
      name: "나폴리 화덕피자",
      category: "pizza",
      emoji: "🍕",
      tone: "orange",
      rating: 4.6,
      reviewCount: 967,
      deliveryTime: [35, 50],
      deliveryFee: 3500,
      minOrder: 18000,
      address: "서울 송파구 가락로 98",
      hours: "11:30 ~ 22:00",
      notice: "500도 화덕에서 90초간 구워냅니다 🔥",
      isOpen: true,
    },
    {
      id: "store_5",
      name: "사천성 짬뽕각",
      category: "chinese",
      emoji: "🥢",
      tone: "purple",
      rating: 4.5,
      reviewCount: 1730,
      deliveryTime: [25, 40],
      deliveryFee: 2500,
      minOrder: 14000,
      address: "서울 송파구 석촌호수로 12",
      hours: "11:00 ~ 21:30",
      notice: "불맛 가득한 정통 사천식 짬뽕 전문점입니다.",
      isOpen: true,
    },
    {
      id: "store_6",
      name: "스시 오마카세 류",
      category: "japanese",
      emoji: "🍣",
      tone: "blue",
      rating: 4.9,
      reviewCount: 511,
      deliveryTime: [30, 40],
      deliveryFee: 4000,
      minOrder: 25000,
      address: "서울 송파구 송파대로 567",
      hours: "11:30 ~ 21:00",
      notice: "당일 아침 수산시장 직송 재료만 사용합니다.",
      isOpen: true,
    },
    {
      id: "store_7",
      name: "달콤상점 케이크랩",
      category: "cafe",
      emoji: "🍰",
      tone: "pink",
      rating: 4.8,
      reviewCount: 2204,
      deliveryTime: [15, 25],
      deliveryFee: 1000,
      minOrder: 8000,
      address: "서울 송파구 방이동 44-5",
      hours: "09:00 ~ 22:00",
      notice: "수제 디저트라 조기 품절될 수 있어요 🧁",
      isOpen: true,
    },
    {
      id: "store_8",
      name: "한밤의 야식왕 족발",
      category: "korean",
      emoji: "🍖",
      tone: "brown",
      rating: 4.4,
      reviewCount: 689,
      deliveryTime: [40, 55],
      deliveryFee: 3000,
      minOrder: 20000,
      address: "서울 송파구 문정로 23",
      hours: "16:00 ~ 02:00",
      notice: "오늘은 휴무입니다. 내일 만나요!",
      isOpen: false,
    },
  ];

  const MENUS = [
    // 민족떡볶이 본점
    { id: "m1_1", storeId: "store_1", name: "국민 떡볶이", desc: "쫀득한 밀떡과 비법 고추장 소스의 정석 조합", price: 6500, emoji: "🌶️", popular: true },
    { id: "m1_2", storeId: "store_1", name: "로제 떡볶이", desc: "크림과 고추장의 부드러운 만남, 호불호 없는 맛", price: 8500, emoji: "🥫", popular: true },
    { id: "m1_3", storeId: "store_1", name: "모둠 튀김 (5개)", desc: "오징어·김말이·야채·고구마·만두 튀김 세트", price: 5000, emoji: "🍤" },
    { id: "m1_4", storeId: "store_1", name: "수제 순대", desc: "당면 가득 쫄깃한 전통 순대 한 접시", price: 5500, emoji: "🍢" },
    { id: "m1_5", storeId: "store_1", name: "치즈 김밥", desc: "고소한 치즈가 듬뿍 들어간 꼬마김밥", price: 4500, emoji: "🍙", soldOut: true },

    // 황금올리브 치킨공방
    { id: "m2_1", storeId: "store_2", name: "황금올리브 후라이드", desc: "겉바속촉의 교과서, 시그니처 후라이드", price: 19000, emoji: "🍗", popular: true },
    { id: "m2_2", storeId: "store_2", name: "매운양념 치킨", desc: "단맛과 매운맛의 황금비율 양념 소스", price: 20000, emoji: "🔥", popular: true },
    { id: "m2_3", storeId: "store_2", name: "반반 치킨", desc: "후라이드 반 + 양념 반, 고민 끝!", price: 20500, emoji: "🌓" },
    { id: "m2_4", storeId: "store_2", name: "치즈볼 (8개)", desc: "쭉 늘어나는 모짜렐라 치즈볼", price: 6000, emoji: "🧀" },
    { id: "m2_5", storeId: "store_2", name: "갈릭 감자튀김", desc: "마늘향 가득한 바삭 감자튀김", price: 4500, emoji: "🍟" },

    // 할매 손칼국수
    { id: "m3_1", storeId: "store_3", name: "바지락 칼국수", desc: "시원한 바지락 육수에 쫄깃한 생면", price: 9000, emoji: "🍜", popular: true },
    { id: "m3_2", storeId: "store_3", name: "들깨 칼국수", desc: "고소하고 진한 들깨 국물의 건강한 맛", price: 10000, emoji: "🥣" },
    { id: "m3_3", storeId: "store_3", name: "왕만두 (4개)", desc: "한 입 가득 육즙 가득 수제 왕만두", price: 7000, emoji: "🥟", popular: true },
    { id: "m3_4", storeId: "store_3", name: "보리밥 비빔밥", desc: "갓 지은 보리밥에 제철나물 가득", price: 9500, emoji: "🍚" },

    // 나폴리 화덕피자
    { id: "m4_1", storeId: "store_4", name: "마르게리타", desc: "산 마르자노 토마토와 프레시 모짜렐라", price: 16500, emoji: "🍕", popular: true },
    { id: "m4_2", storeId: "store_4", name: "고르곤졸라 꿀피자", desc: "달콤한 꿀과 치즈의 풍미가 일품", price: 18500, emoji: "🍯", popular: true },
    { id: "m4_3", storeId: "store_4", name: "디아볼라", desc: "매콤한 살라미가 올라간 어른의 피자", price: 19500, emoji: "🌶️" },
    { id: "m4_4", storeId: "store_4", name: "트러플 크림 파스타", desc: "트러플 오일 향 가득한 크림 파스타", price: 14000, emoji: "🍝" },
    { id: "m4_5", storeId: "store_4", name: "리코타 치즈 샐러드", desc: "수제 리코타와 신선한 채소", price: 11000, emoji: "🥗", soldOut: true },

    // 사천성 짬뽕각
    { id: "m5_1", storeId: "store_5", name: "불맛 짬뽕", desc: "웍헤이 가득, 해물 듬뿍 사천식 짬뽕", price: 10000, emoji: "🍜", popular: true },
    { id: "m5_2", storeId: "store_5", name: "간짜장", desc: "주문 즉시 볶아내는 진한 간짜장", price: 8500, emoji: "🥡" },
    { id: "m5_3", storeId: "store_5", name: "꿔바로우", desc: "쫀득바삭한 찹쌀 탕수육", price: 16000, emoji: "🥩", popular: true },
    { id: "m5_4", storeId: "store_5", name: "마라샹궈 (2인)", desc: "얼얼한 마라와 갖은 야채·고기 볶음", price: 22000, emoji: "🌶️" },

    // 스시 오마카세 류
    { id: "m6_1", storeId: "store_6", name: "모둠 스시 12P", desc: "셰프 엄선 제철 생선 스시 12피스", price: 28000, emoji: "🍣", popular: true },
    { id: "m6_2", storeId: "store_6", name: "연어 아부리 8P", desc: "토치로 구워낸 고소한 연어 스시", price: 18000, emoji: "🐟", popular: true },
    { id: "m6_3", storeId: "store_6", name: "우니 카이센동", desc: "성게알과 해산물이 가득한 덮밥", price: 32000, emoji: "🥢" },
    { id: "m6_4", storeId: "store_6", name: "미소시루", desc: "정통 일본식 된장국", price: 3000, emoji: "🍵" },

    // 달콤상점 케이크랩
    { id: "m7_1", storeId: "store_7", name: "바스크 치즈케이크", desc: "겉은 진하게 태우고 속은 촉촉하게", price: 7500, emoji: "🍰", popular: true },
    { id: "m7_2", storeId: "store_7", name: "딸기 생크림 케이크", desc: "제철 딸기를 아낌없이 올린 시그니처", price: 8500, emoji: "🍓", popular: true },
    { id: "m7_3", storeId: "store_7", name: "아인슈페너", desc: "수제 크림이 올라간 비엔나 커피", price: 6000, emoji: "☕" },
    { id: "m7_4", storeId: "store_7", name: "쑥 라떼", desc: "국산 쑥으로 만든 구수한 라떼", price: 6500, emoji: "🍵", soldOut: true },

    // 한밤의 야식왕 족발
    { id: "m8_1", storeId: "store_8", name: "앞다리 족발 (중)", desc: "잡내 없이 부드러운 국산 앞다리", price: 35000, emoji: "🍖", popular: true },
    { id: "m8_2", storeId: "store_8", name: "불족발 (중)", desc: "화끈하게 매운 직화 불족발", price: 37000, emoji: "🔥" },
    { id: "m8_3", storeId: "store_8", name: "막국수", desc: "족발과 찰떡궁합 메밀 막국수", price: 7000, emoji: "🍜" },
  ];

  const COUPONS = [
    {
      id: "coupon_welcome",
      title: "첫 주문 환영 쿠폰",
      desc: "전 가게 사용 가능",
      type: "amount",
      value: 3000,
      minOrder: 15000,
      badge: "BEST",
    },
    {
      id: "coupon_free_delivery",
      title: "배달팁 무료 쿠폰",
      desc: "배달팁 전액 할인",
      type: "delivery",
      value: 0,
      minOrder: 12000,
      badge: "HOT",
    },
    {
      id: "coupon_10percent",
      title: "10% 할인 쿠폰",
      desc: "최대 5,000원 할인",
      type: "percent",
      value: 10,
      maxDiscount: 5000,
      minOrder: 20000,
      badge: null,
    },
  ];

  const DEFAULT_USER = {
    name: "김배달",
    nickname: "배고픈호랑이",
    address: "서울 송파구 위례성대로 2 (방이동)",
    grade: "고마운분",
  };

  return { CATEGORIES, STORES, MENUS, COUPONS, DEFAULT_USER };
})();
