# 精选目录 JSON 格式（`letv.curated/v1`）

用于在 Letv 中通过一个 HTTPS 地址提供“健康、可控、可定制”的精选首页。JSON 只描述数据，不包含脚本；内容由后端程序生成，元数据也由后端自动补全，前端和运营不需要手工填写全部字段。

把 JSON 放到 GitHub 后，在 App 的「精选目录」内置插件中填入 raw 地址即可，例如：

```text
https://raw.githubusercontent.com/<user>/<repo>/main/curated.json
```

> 本版本是结构变更后的版本，旧的 `sections` / `channels[].sectionId` 扁平结构不再使用。

## 1. 结构总览

```text
Catalog
├─ channels[]             左侧频道菜单
│  └─ subjects[]          频道下的专题
│     └─ widgets[]        专题里的资源组件
│        └─ itemIds[]     引用顶层 items
└─ items[]                顶层内容库
```

- `channels` 决定左侧导航。
- `subjects` 是频道内可滚动的专题区块，`subject.type` 决定布局。
- `widgets` 描述“这个专题展示哪一类资源”，`widgetType` 即资源组件类型。
- `items` 统一放在顶层，供多个频道、专题、组件复用，避免重复数据。

## 2. 完整示例

```json
{
  "schema": "letv.curated/v1",
  "id": "healthy-classics",
  "name": "健康经典馆",
  "version": 1,
  "language": "zh-CN",
  "description": "纪录片、经典动画电影、经典影视与直播频道",
  "updatedAt": "2026-12-28",
  "channels": [
    {
      "id": "movie",
      "title": "电影",
      "icon": "film",
      "subtitle": "电影专题",
      "subjects": [
        {
          "id": "featured-movie",
          "title": "年度推荐",
          "subtitle": "编辑精选",
          "type": "hero",
          "widgets": [
            {
              "id": "w-featured",
              "title": "年度推荐",
              "widgetType": "movie",
              "itemIds": ["spirited-away"]
            }
          ]
        },
        {
          "id": "2026-movie",
          "title": "2026 年度电影榜单",
          "subtitle": "编辑精选 · 一行三列",
          "type": "row-3",
          "ranked": true,
          "widgets": [
            {
              "id": "w-movies",
              "title": "年度佳片",
              "widgetType": "movie",
              "itemIds": [
                "shawshank",
                "spirited-away",
                "interstellar",
                "totoro",
                "truman-show"
              ]
            }
          ]
        },
        {
          "id": "mix-watch",
          "title": "24 小时随心看",
          "subtitle": "电影 / 电视剧 / 直播组件组合",
          "type": "row-3",
          "widgets": [
            {
              "id": "w-mix-tv",
              "title": "电视剧",
              "widgetType": "tv",
              "itemIds": ["reply-1988"]
            },
            {
              "id": "w-mix-movie",
              "title": "电影",
              "widgetType": "movie",
              "itemIds": ["spirited-away"]
            },
            {
              "id": "w-mix-live",
              "title": "直播",
              "widgetType": "live",
              "itemIds": ["cctv1"]
            }
          ]
        }
      ]
    },
    {
      "id": "live",
      "title": "直播频道",
      "icon": "globe",
      "subjects": [
        {
          "id": "cctv",
          "title": "央视频道",
          "subtitle": "直播 · 一行四列",
          "type": "row-4",
          "widgets": [
            {
              "id": "w-cctv",
              "title": "央视",
              "widgetType": "live",
              "itemIds": ["cctv1"]
            }
          ]
        }
      ]
    },
    {
      "id": "documentary",
      "title": "纪录片",
      "icon": "sparkles",
      "subjects": [
        {
          "id": "nature",
          "title": "自然与科普",
          "subtitle": "纪录片 · 一行两列",
          "type": "row-2",
          "widgets": [
            {
              "id": "w-earth",
              "title": "自然",
              "widgetType": "movie",
              "itemIds": ["planet-earth", "our-planet"]
            }
          ]
        },
        {
          "id": "classic-categories",
          "title": "按类型浏览",
          "type": "row-2",
          "widgets": [
            {
              "id": "w-tiles",
              "title": "分类",
              "widgetType": "tiles",
              "tiles": [
                { "title": "自然", "icon": "sparkles", "page": "channel:documentary" }
              ]
            }
          ]
        }
      ]
    }
  ],
  "items": [
    {
      "id": "planet-earth",
      "kind": "tv",
      "title": "地球脉动",
      "originalTitle": "Planet Earth",
      "aliases": ["地球脉动 第一季", "Planet Earth I"],
      "year": 2006,
      "rating": 9.7,
      "poster": "https://example.com/posters/planet-earth.jpg",
      "backdrop": "https://example.com/backdrops/planet-earth.jpg",
      "overview": "BBC 自然纪录片，展示地球各地的自然生态。",
      "genres": ["纪录片", "自然"],
      "countries": ["英国"],
      "runtime": "50分钟/集",
      "episodeCount": 11,
      "badges": ["4K", "经典"],
      "ids": { "douban": "1960353", "tmdb": "1044", "imdb": "tt0795176" },
      "seasons": [
        { "number": 1, "title": "第1季", "year": 2006, "episodeCount": 11 }
      ],
      "cast": [{ "name": "David Attenborough", "role": "旁白" }],
      "match": {
        "titles": ["地球脉动", "Planet Earth"],
        "year": 2006,
        "strictYear": false
      }
    },
    {
      "id": "our-planet",
      "kind": "tv",
      "title": "我们的星球",
      "originalTitle": "Our Planet",
      "year": 2019,
      "rating": 9.3,
      "poster": "https://example.com/posters/our-planet.jpg",
      "backdrop": "https://example.com/backdrops/our-planet.jpg",
      "genres": ["纪录片", "自然"],
      "countries": ["英国"],
      "episodeCount": 8,
      "badges": ["4K"],
      "match": { "titles": ["我们的星球", "Our Planet"], "year": 2019 }
    },
    {
      "id": "shawshank",
      "kind": "movie",
      "title": "肖申克的救赎",
      "year": 1994,
      "rating": 9.7,
      "badges": ["经典"]
    },
    {
      "id": "interstellar",
      "kind": "movie",
      "title": "星际穿越",
      "year": 2014,
      "rating": 9.4,
      "badges": ["4K"]
    },
    {
      "id": "totoro",
      "kind": "movie",
      "title": "龙猫",
      "year": 1988,
      "rating": 9.2
    },
    {
      "id": "truman-show",
      "kind": "movie",
      "title": "楚门的世界"
    },
    {
      "id": "spirited-away",
      "kind": "movie",
      "title": "千与千寻",
      "originalTitle": "千と千尋の神隠し",
      "aliases": ["Spirited Away", "神隐少女"],
      "year": 2001,
      "rating": 9.4,
      "poster": "https://example.com/posters/spirited-away.jpg",
      "backdrop": "https://example.com/backdrops/spirited-away.jpg",
      "overview": "宫崎骏经典动画电影。",
      "genres": ["动画", "奇幻", "冒险"],
      "countries": ["日本"],
      "runtime": "125分钟",
      "badges": ["高清", "经典"],
      "ids": { "douban": "1291561", "tmdb": "129", "imdb": "tt0245429" },
      "match": { "titles": ["千与千寻", "Spirited Away"], "year": 2001 }
    },
    {
      "id": "reply-1988",
      "kind": "tv",
      "title": "请回答 1988",
      "originalTitle": "응답하라 1988",
      "aliases": ["回答吧1988"],
      "year": 2015,
      "rating": 9.7,
      "poster": "https://example.com/posters/reply-1988.jpg",
      "overview": "双门洞五个家庭的温暖日常。",
      "genres": ["剧情", "家庭", "喜剧"],
      "countries": ["韩国"],
      "episodeCount": 20,
      "badges": ["高分"],
      "ids": { "douban": "26302614", "tmdb": "71709" },
      "playlines": [
        {
          "name": "线路1",
          "episodes": [
            { "name": "第1集", "url": "https://example.com/video/reply-1988-01.m3u8" },
            { "name": "第2集", "url": "https://example.com/video/reply-1988-02.m3u8" }
          ]
        }
      ]
    },
    {
      "id": "cctv1",
      "kind": "live",
      "title": "CCTV-1 综合",
      "group": "央视",
      "logo": "https://example.com/logos/cctv1.png",
      "streams": [
        { "name": "高清", "url": "https://example.com/live/cctv1-hd.m3u8" },
        { "name": "标清", "url": "https://example.com/live/cctv1-sd.m3u8" }
      ]
    }
  ]
}
```

## 3. 顶层字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `schema` | 是 | 固定为 `letv.curated/v1` |
| `id` | 是 | 目录唯一标识，便于缓存与排错 |
| `name` | 是 | 目录名称 |
| `version` | 否 | 目录内容版本号，建议每次更新递增 |
| `language` | 否 | 默认语言，例如 `zh-CN` |
| `description` | 否 | 目录说明 |
| `updatedAt` | 否 | 最后更新时间（ISO 日期或时间戳） |
| `channels` | 是 | 频道列表 |
| `items` | 是 | 顶层内容库 |

## 4. 频道 `channels[]`

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 频道 ID，全局唯一 |
| `title` | 是 | 左侧菜单显示名 |
| `icon` | 否 | 图标名：`film` / `tv` / `globe` / `sparkles` 等；不填按标题推断 |
| `subtitle` | 否 | 频道副标题 |
| `description` | 否 | 频道说明 |
| `backdrop` | 否 | 频道页背景图（HTTPS） |
| `subjects` | 是 | 专题列表 |

## 5. 专题 `subjects[]`

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 专题 ID，同一频道内唯一 |
| `title` | 是 | 专题标题 |
| `subtitle` | 否 | 专题副标题（如「编辑精选 · 一行三列」） |
| `type` | 是 | 布局类型，见下表 |
| `ranked` | 否 | `true` 时在卡片上显示排名序号（榜单类专题） |
| `widgets` | 是 | 资源组件列表，至少一个有效组件 |

### `type` 可选值

| `type` | 含义 | 布局 |
|---|---|---|
| `hero` | 大图焦点 | 单张主视觉，可切换多张 |
| `row-1` | 一行一列 | 纵向单列卡片 |
| `row-2` | 一行两列 | 网格，每行 2 个 |
| `row-3` | 一行三列 | 网格，每行 3 个 |
| `row-4` | 一行四列 | 网格，每行 4 个 |
| `list` | 列表 | 纵向紧凑列表 |

`type` 只能使用上述语义化值，不要用 `A` / `B` 之类的占位符。

### 单组件与多组件

- **单 widget**：该组件的条目按 `subject.type` 的列数展示。
- **多 widget**：每个 widget 都是专题内的子块，保持各自 `widgetType` 的数据类型，并沿用 `subject.type` 的列数；例如同一专题可同时包含电视剧、电影和直播组件。
- `subject.ranked: true` 时，视频类组件按展示顺序显示排名。

## 6. 资源组件 `widgets[]`

`widgetType` 就是资源组件类型，**不再使用 `resourceType` 字段**。

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 组件 ID，同一专题内唯一 |
| `title` | 否 | 多组件专题的子块标题；单组件时可省略，默认使用专题标题 |
| `widgetType` | 是 | 资源组件类型，见下表 |
| `itemIds` | 否 | 引用顶层 `items[].id`，按顺序展示 |
| `text` | 否 | `widgetType=text` 时的文字内容 |
| `tiles` | 否 | `widgetType=tiles` 时的分类入口，格式 `{ title, icon?, page?, list? }` |

### `widgetType` 可选值

| `widgetType` | 资源类型 | 数据来源 |
|---|---|---|
| `movie` | 电影 | `items` 中 `kind=movie` 的条目 |
| `tv` | 电视剧 | `items` 中 `kind=tv` 的条目 |
| `live` | 直播 | `items` 中 `kind=live` 的条目 |
| `text` | 文字 | 组件自身的 `text` |
| `tiles` | 分类入口 | 组件自身的 `tiles` |

- `widgetType` 与 `itemIds` 中条目的 `kind` 必须匹配；不匹配的条目会被忽略。
- `text` / `tiles` 组件不引用 `items`。
- 同一 `itemId` 可以在多个组件中出现，顶层 `items` 只需定义一次。

## 7. 内容库 `items[]`

### 公共字段

- 必填：`id`、`kind`（`movie` / `tv` / `live`）、`title`
- **这是最小必填集合**：其余字段由后端程序自动补全，缺失时不应阻塞展示或播放。

### 影视条目（`kind = movie | tv`）

常用可选字段：

- 基础信息：`originalTitle`、`aliases`、`year`、`rating`、`poster`、`backdrop`、`logo`、`subtitle`、`overview`
- 结构化信息：`genres`、`countries`、`runtime`、`episodeCount`、`seasons`、`directors`、`cast`、`backdrops`
- 外部 ID：`ids`（`douban` / `tmdb` / `imdb` 等）
- 展示标签：`badges`（如 `["4K", "高清", "经典", "高分"]`）
- 播放源匹配：`match`（见第 8 节）
- 直接播放：`playurl` / `playlines`（见第 9 节）
- 点击行为覆盖：`action`（`auto` / `play` / `detail`，见第 10 节）

纪录片、科普、动画仍使用 `movie` / `tv`，通过 `genres`、`tags`、`badges` 区分，不新增类型。

### 直播条目（`kind = live`）

| 字段 | 必填 | 说明 |
|---|---|---|
| `group` | 否 | 分组，例如 `央视` / `卫视` |
| `logo` | 否 | 台标图片地址 |
| `streams` | 是（或 `playurl`） | 直播线路数组 |
| `streams[].name` | 否 | 线路名，例如 `高清` / `标清` |
| `streams[].url` | 是 | 直播媒体地址（HLS / FLV 等，由播放器决定支持格式） |
| `streams[].headers` | 否 | 请求头，例如 `Referer` |
| `playurl` | 否 | 只有一条线路时的字符串简写 |

直播频道点击后直接播放，不进入详情页。

## 8. 播放源匹配 `match`

没有 `playurl` / `playlines` 的影视条目走已配置播放源自动匹配：

```json
"match": {
  "titles": ["地球脉动", "Planet Earth"],
  "year": 2006,
  "strictYear": false
}
```

- `titles`：按顺序尝试搜索的标题；不填时默认使用 `title`、`originalTitle`、`aliases`。
- `year`：优先匹配年份；不填时使用条目的 `year`。
- `strictYear`：`true` 时必须年份一致，默认 `false`。

App 应使用 `match.titles` 依次搜索播放源，归一化标题后精确匹配，多候选时用年份过滤；没有可靠匹配时显示“未匹配播放源”，不要直接取播放源搜索的第一个结果。

## 9. 直接播放：`playurl` / `playlines`

有资源地址的条目应直接播放。

单条直链使用字符串 `playurl`：

```json
"playurl": "https://example.com/video/planet-earth-01.m3u8"
```

多线路、多集或需要请求头时使用 `playlines`：

```json
"playlines": [
  {
    "name": "线路1",
    "episodes": [
      {
        "name": "第1集",
        "url": "https://example.com/video/planet-earth-01.m3u8",
        "headers": { "Referer": "https://example.com/" }
      }
    ]
  }
]
```

- 有 `playurl` / `playlines` 时优先直接播放；多线路、多集进入线路/选集。
- 不要让 `playurl` 同时承担字符串和对象两种类型。
- 直链失效时由 App 提示播放失败，不回退到播放源猜标题。

## 10. 点击行为与 `action`

默认 `action: "auto"`，按条目自身能力分流：

| 场景 | 行为 |
|---|---|
| 影视条目有 `playurl` / `playlines` | 直接播放；多线路多集进入选集/线路 |
| 影视条目没有播放地址 | 进入详情页，再按播放源匹配 |
| 直播条目 | 直接播放；多线路可切换 |
| 「查看全部」 | 打开专题列表，不直接播放 |

可选覆盖字段 `action`：

| `action` | 行为 |
|---|---|
| `auto`（默认） | 按上表自动判断 |
| `play` | 有地址时直接播放；没有地址时仍走详情/匹配 |
| `detail` | 影视条目总是进入详情页（即使有地址）；直播条目不受影响 |

## 11. 后端元数据补全

运营/目录提供方只需填写最小字段，**补全由后端程序自动完成**，不是人工逐条编辑：

1. JSON 中显式写出的字段优先级最高；只补空，不覆盖已有值。
2. 其次读本地缓存的补全结果。
3. 有 `ids.douban` / `ids.tmdb` 时查对应详情补全。
4. 否则用 `title` + `aliases` + `year` 搜索匹配后补全。
5. 仍缺失时，用播放源返回的元数据兜底。
6. 仍无法补全时保留占位或隐藏该条，不阻塞页面和播放。

置信度低的结果宁可不用，也不要写入错误的海报、简介或年份。补全失败不影响精选目录渲染。

不支持通用筛选（年代 / 国家 / 类型）：当前 App 和内置数据源没有该能力，本期明确不做；分类入口用 `tiles` + 固定专题表达即可。

## 12. 校验与限制

- JSON 必须是数据，不允许 HTML / JS / 脚本 URL。
- `schema` 必须等于 `letv.curated/v1`。
- `channels`、`items` 必须是数组；`channels[].id` 全局唯一。
- `widgets[].itemIds` 必须引用存在的 `items`；`kind` 与 `widgetType` 不一致的条目会被丢弃。
- 建议限制：JSON ≤ 2MB、条目 ≤ 2000、单字符串 ≤ 4000 字符。
- `poster` / `backdrop` / `logo` 只允许 `http` / `https`。
- 按 URL 缓存并支持手动刷新；刷新失败时保留上一次成功的缓存。
