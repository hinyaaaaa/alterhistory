/* 言い回しを組み合わせで作る。同じ種類の中では通し番号で割り振るので、組み合わせを使い切るまで重ならない。保存はしない */
const h = (s) => { let n = 2166136261; for (const c of String(s)) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0; return n; };
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const L = (s) => s.split("|");

/* n: 通し番号（またはID）, slots: 候補の配列の配列 */
export function mix(n, salt, slots) {
  const total = slots.reduce((t, a) => t * a.length, 1);
  let stride = 1 + Math.floor(total * 0.618); while (gcd(stride, total) !== 1) stride++;
  let i = ((typeof n === "number" ? n : h(n)) % total * stride + (h(salt) % total)) % total;
  return slots.map((a) => { const x = a[i % a.length]; i = Math.floor(i / a.length); return x; });
}
export const ordinal = (collection, id) => Math.max(0, Object.keys(collection ?? {}).indexOf(id));

const COLOUR = L("紅|藍|金|銀|白|黒|緑|紫|橙|浅葱|鈍色|朱"), CHARGE = L("鷲|麦の穂|塔|三日月|舟|鍵|樫|狼|鹿|蛇|魚|車輪|剣|杯|星|山|波|門|鐘|灯|馬|蜂"), LAYOUT = L("地に一つの|地に向かい合う二つの|地に三つ並ぶ|斜め分けの地に据えた|地の中央に冠をいただく|縁取りした地に立つ");
export const crest = (n, salt) => { const [c, l, t] = mix(n, salt, [COLOUR, LAYOUT, CHARGE]); return `${c}の${l}${t}`; };

const M_A = L("根|灯|約|蔵|門|剣|舟|麦|石|水|名|道|火|屋根|種|鐘"), M_B = L("は折れても残る|は次の手へ渡す|は剣より重い|は民のためにある|は内から開く|は抜く前に研ぐ|は嵐で試される|は踏まれて強くなる|は語らず示す|は濁さず使う|は汚さず継ぐ|は急がず進む|は冬こそ守る|は分けても減らない|は借りたら返す|は先に立つ者が負う");
export const motto = (n, salt) => mix(n, salt, [M_A, M_B]).join("");

const W_A = L("雪の下の芽|遠い川音|灯の油|門の鍵|刈り残した麦|北の星|古い帆|朝の鐘|苔むした石|渡し舟|炉の残り火|枯れぬ井戸|帰る鳥|未完の堤|蔵の鼠|春の泥"), W_B = L("あとは任せる|悔いはない|まだ見たかった|忘れてくれてよい|子らに分けよ|急ぐな|戸を閉ざすな|先に行く|静かに送れ|借りは返せ|争うな|よく眠れる|名は要らぬ|続きを頼む|許せ|よい日だった");
export const lastWords = (n, salt) => { const [a, b] = mix(n, salt, [W_A, W_B]); return `${a}よ、${b}`; };

const AN_A = L("若いころ|冬の陣中で|収穫の祭りの夜に|旅の途中で|大雨の晩に|長い会議のあと|凶作の年に|病の床で|裁きの場で|敵の使者を前にして|初めて蔵を検めた日に|狩りの帰りに|婚礼の席で|夜ふけの書庫で"), AN_B = L("見知らぬ老人と一晩語り合ったという|自分の外套を番兵に与えたという|数の誤りを一つ残らず言い当てたという|最後まで席を立たなかったという|歌を一節作り、二度と口にしなかったという|約束を紙に書かせ、生涯持ち歩いたという|食事を兵と同じ量に減らさせたという|罪人の言い分を三度聞き直したという|飼っていた鳥を放したという|地図を床に広げて朝を迎えたという|贈り物を受け取らず送り返したという|馬の名を順に呼んだという|黙って井戸をのぞき込んでいたという|笑って取り合わなかったという");
export const anecdote = (n, salt) => mix(n, salt, [AN_A, AN_B]).join("、");

const D_A = L("長わずらいの末だった|急な熱だった|古傷が開いた|旅の疲れがたたった|眠ったまま目覚めなかった|食あたりだった|落馬がもとだった|胸の病だった"), D_B = L("毒を盛られた|呪いをかけられた|身内が手当てを遅らせた|医師が薬を誤った|戦の傷を隠していた|自ら食を断った|死を伏せて代わりを立てていた|予言を恐れて衰えた");
export const theories = (n, salt) => { const [a, b] = mix(n, salt, [D_A, D_B]); return [`当時の記録: ${a}という。`, `後世の説: ${b}とする見方もある。`]; };

const T_A = L("新月の晩|夜明け前|種まきの月|葬りの日|婚礼の朝|雷の鳴る日|川の増す季節|王の忌日|初雪の日|満月の夜"), T_B = L("井戸を掘らない|刃物を研がない|火を借りない|名を大声で呼ばない|舟を出さない|穀物を量らない|髪を切らない|橋を渡り返さない|口笛を吹かない|鳥を追わない|戸口に座らない|借金を取り立てない|鏡を覆わずに置かない|新しい衣を着ない");
export const taboo = (n, salt) => mix(n, salt, [T_A, T_B]).join("に");

const PROVERB = {
  famine: [L("蔵の底を見てから|鼠が逃げてから|種籾を食べてから|市が空になってから|隣の煙が消えてから|雨を待ちきってから"), L("種をまくな|悔いても遅い|蔵を建てるな|値を数えるな|祈っても遅い|鍬を研ぐな")],
  war_ended: [L("勝った年の借りは|焼けた橋の値は|捨てた槍の錆は|奪った畑の恨みは|凱旋の太鼓の音は|敗れた日の涙は"), L("三代残る|孫が払う|冬に思い出す|酒では消えない|石より長持ちする|帳面に載らない")],
  dynasty_changed: [L("屋根が替わっても|旗を染め直しても|印章を鋳直しても|門の名を削っても|歌の主を変えても|席順が乱れても"), L("柱は見られる|税吏は同じ顔|井戸の味は変わらない|古い犬は覚えている|壁の染みは残る|麦は同じに実る")],
  disaster_struck: [L("静かな年にこそ|鳥が騒がぬうちに|川が細る夏に|空が青い朝にも|子が生まれた春に|蔵が満ちた秋に"), L("堤を見よ|屋根を直せ|高い道を覚えよ|水を汲み置け|隣に声をかけよ|舟をつなぎ直せ")],
};
export const proverb = (kind, n) => mix(n, kind, PROVERB[kind] ?? PROVERB.famine).join("");

const R_A = L("屋根|川|市|塔|畑|港|王の庭|城壁|森|井戸"), R_B = L("がみな金色だという|は夜も光るという|に終わりがないという|では石が歌うという|に獣が番をしているという|は年に一度消えるという|を女だけが治めるという|には影がないという|は塩でできているという|を見た者は帰らないという");
export const rumor = (n, salt) => `その国の${mix(n, salt, [R_A, R_B]).join("")}`;

const LAYER = [
  [L("兵の数が|敵の旗の数が|城の高さが|渡った川の幅が|包囲の月数が|捕らえた者の数が"), L("何倍にも語られる|年ごとに増えていく|語り手ごとに違ってくる|大げさに歌われる")],
  [L("勲功が|知恵のある策が|最後の一撃が|勇ましい言葉が|身を捨てた行いが|降伏を許した情けが"), L("一人の英雄に集められる|王ひとりの手柄になる|実在の怪しい兵に託される|土地の祖先の話になる")],
  [L("敵は|裏切り者は|敵の王は|敗れた町は|戦の始まりは|勝敗の分かれ目は"), L("悪鬼のように描かれる|天のしるしとともに語られる|昔の神話に重ねられる|教訓の寓話になる")],
];
export const layer = (tier, n) => mix(n, `layer${tier}`, LAYER[tier]).join("");

const N_A = L("匿名の手紙|色あせた手紙|焦げた帳面|欠けた墓碑|書き損じの訴状|子に宛てた覚え書き|押し花を挟んだ日記|借用の証文|祭りの寄進札|壁の落書き"), N_B = L("が一つ残る|が家に伝わる|が蔵から出た|が寺に預けられた|の写しだけがある|が隣人の手で守られた");
export const trace = (n, salt) => mix(n, salt, [N_A, N_B]).join("");

/* 地形から、町の名の意味・異名・産物・名物を決める。地形がないときは null */
export function placeLore(world, cell, n) {
  const c = world?.cell; if (!c || cell == null) return null;
  const coast = c.coastDist?.[cell] <= 1, river = !!c.river?.[cell], high = (c.mountain?.[cell] ?? 0) > 0.3, wet = c.moisture?.[cell], temp = c.temp?.[cell];
  const land = [coast && "海辺", river && "川", high && "山", wet != null && wet < 0.25 && "乾いた野", wet != null && wet > 0.7 && "湿った森"].filter(Boolean);
  if (!land.length) land.push("平野");
  const goods = [];
  if (coast) goods.push("干し魚", "塩", "貝細工", "魚の油", "帆布");
  if (river) goods.push("川魚", "葦の籠", "水車挽きの粉", "染め布");
  if (high) goods.push("石材", "鉱石", "羊毛", "山の薬草", "木炭");
  if (wet != null && wet < 0.25) goods.push("毛織の敷物", "岩塩", "乾し果実", "革");
  if (wet != null && wet > 0.7) goods.push("木材", "樹脂", "蜂蜜", "茸");
  goods.push("麦", "豆", "陶器", "麻布", "鉄の農具", "果実酒");
  const [feature, shape] = mix(n, "nick", [land, L("の門|の市|の鐘|の灯|の庭|の背|の口|の宿|の渡し|の蔵|の見張り台|の七つ辻")]);
  const [mean, what] = mix(n, "mean", [land, L("の曲がり目|のはずれ|の集まる所|を望む丘|の古い野営地|の最初の井戸|の境の石|の休み場")]);
  const [g1] = mix(n, "g1", [goods]), rest = goods.filter((g) => g !== g1), [g2] = mix(n, "g2", [rest]);
  const food = [coast && "魚", river && "川魚", high && "山菜", wet != null && wet < 0.25 && "果実", wet != null && wet > 0.7 && "茸"].filter(Boolean), craft = [coast && "貝", river && "葦", high && "石", wet != null && wet < 0.25 && "革", wet != null && wet > 0.7 && "木"].filter(Boolean);
  const dishes = [...["燻した", "塩漬けの", "香草で煮た", "干した", "蜜に漬けた"].flatMap((a) => [...food, "豆"].map((b) => a + b)), ...["彫り模様の", "藍で染めた", "祭り用の", "手仕上げの", "漆塗りの"].flatMap((a) => [...craft, "陶"].map((b) => `${a}${b}細工`))];
  const [specialty] = mix(n, "dish", [dishes]);
  const warmth = temp == null ? "" : temp < 5 ? "冬は長く厳しい。" : temp > 22 ? "一年を通して暑い。" : "";
  return { meaning: `${mean}${what}`, nickname: `${feature}${shape}`, goods: `${g1}と${g2}`, specialty, land: land.join("と"), warmth };
}
