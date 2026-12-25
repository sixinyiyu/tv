# 精选目录首页 JSON 格式（`letv.curated/v1`）

用于在 Letv 中通过一个 HTTPS 地址提供“健康、可控、可定制”的精选首页：只描述内容元数据和播放源匹配提示，不包含脚本；条目本身可以不包含播放地址，播放时由 App 使用已配置的 MacCMS / WebDAV / TVBox 等播放源自动匹配。

把 JSON 放到 GitHub 后，在 App 中输入 raw 地址即可，例如：

```text
https://raw.githubusercontent.com/<user>/<repo>/main/curated.json
```

## 顶层结构

```json
{
  "schema": "letv.curated/v1",
  "id": "healthy-classics",
  "name": "健康经典馆",
  "version": 1,
  "language": "zh-CN",
  "description": "纪录片、经典动画电影、经典影视与教学科普",
  "updatedAt": "2026-12-25",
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
      "tags": ["科普", "亲子", "经典"],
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
      "tags": ["经典动画", "亲子"],
      "ids": { "douban": "1291561", "tmdb": "129", "imdb": "tt0245429" },
      "match": { "titles": ["千与千寻", "Spirited Away"], "year": 2001 }
    },
    {
      "id": "the-shawshank-redemption",
      "kind": "movie",
      "title": "肖申克的救赎",
      "originalTitle": "The Shawshank Redemption",
      "aliases": ["刺激1995", "月黑高飞"],
      "year": 1994,
      "rating": 9.7,
      "poster": "https://example.com/posters/shawshank.jpg",
      "backdrop": "https://example.com/backdrops/shawshank.jpg",
      "overview": "经典剧情电影。",
      "genres": ["剧情", "犯罪"],
      "countries": ["美国"],
      "runtime": "142分钟",
      "tags": ["经典电影"],
      "ids": { "douban": "1292052", "tmdb": "278", "imdb": "tt0111161" },
      "match": { "titles": ["肖申克的救赎", "The Shawshank Redemption"], "year": 1994 }
    },
    {
      "id": "journey-to-the-west-1986",
      "kind": "tv",
      "title": "西游记",
      "originalTitle": "西游记 1986",
      "aliases": ["86版西游记"],
      "year": 1986,
      "rating": 9.6,
      "poster": "https://example.com/posters/journey-to-the-west.jpg",
      "backdrop": "https://example.com/backdrops/journey-to-the-west.jpg",
      "overview": "经典电视剧。",
      "genres": ["电视剧", "古装", "神话"],
      "countries": ["中国大陆"],
      "episodeCount": 25,
      "tags": ["经典电视剧"],
      "match": { "titles": ["西游记", "86版西游记"], "year": 1986 }
    },
    {
      "id": "the-story-of-maths",
      "kind": "tv",
      "title": "数学的故事",
      "originalTitle": "The Story of Maths",
      "aliases": ["数学的故事 纪录片"],
      "year": 2008,
      "rating": 9.0,
      "poster": "https://example.com/posters/story-of-maths.jpg",
      "backdrop": "https://example.com/backdrops/story-of-maths.jpg",
      "overview": "数学史与科学普及纪录片。",
      "genres": ["纪录片", "科普", "教育"],
      "countries": ["英国"],
      "episodeCount": 4,
      "tags": ["教学", "科普"],
      "match": { "titles": ["数学的故事", "The Story of Maths"], "year": 2008 }
    }
  ],
  "sections": [
    {
      "id": "featured",
      "title": "本周精选",
      "layout": "hero",
      "itemIds": ["planet-earth"]
    },
    {
      "id": "documentary",
      "title": "纪录片",
      "subtitle": "自然 · 地球 · 历史",
      "layout": "posters",
      "itemIds": ["planet-earth"]
    },
    {
      "id": "classic-anime",
      "title": "经典动漫",
      "subtitle": "宫崎骏与经典动画电影",
      "layout": "posters",
      "itemIds": ["spirited-away"]
    },
    {
      "id": "classic-cinema",
      "title": "经典电影",
      "subtitle": "值得反复观看的经典",
      "layout": "backdrops",
      "itemIds": ["the-shawshank-redemption"]
    },
    {
      "id": "classic-tv",
      "title": "经典电视剧",
      "layout": "posters",
      "itemIds": ["journey-to-the-west-1986"]
    },
    {
      "id": "education",
      "title": "教学科普",
      "subtitle": "数学 · 科学 · 通识",
      "layout": "posters",
      "itemIds": ["the-story-of-maths"]
    }
  ],
  "channels": [
    { "id": "documentary", "title": "纪录片", "icon": "film", "order": 10, "sectionId": "documentary" },
    { "id": "classic-anime", "title": "经典动漫", "icon": "sparkles", "order": 20, "sectionId": "classic-anime" },
    { "id": "education", "title": "教学科普", "icon": "bolt", "order": 30, "sectionId": "education" }
  ]
}
```

## 字段说明

### 顶层

| 字段 | 必填 | 说明 |
|---|---|---|
| `schema` | 是 | 固定为 `letv.curated/v1` |
| `id` | 是 | 数据源唯一 ID |
| `name` | 是 | 首页来源名称 |
| `version` | 是 | 数据版本，内容修改时递增 |
| `language` | 否 | 内容语言，默认 `zh-CN` |
| `description` | 否 | 数据源说明 |
| `updatedAt` | 否 | 更新时间 |
| `items` | 是 | 所有内容条目，按 `id` 唯一 |
| `sections` | 是 | 首页区块，按数组顺序展示 |
| `channels` | 否 | 顶部频道，`sectionId` 指向已有区块 |

### 内容条目

- 必填：`id`、`kind`（`movie` / `tv`）、`title`
- 常用可选字段：`originalTitle`、`aliases`、`year`、`rating`、`poster`、`backdrop`、`overview`、`genres`、`countries`、`runtime`、`episodeCount`、`tags`、`ids`、`seasons`、`directors`、`cast`
- 海报/背景图建议使用 HTTPS；图片可以放在 GitHub raw 或 CDN。
- 纪录片、教学科普仍使用 `movie` / `tv`，通过 `genres` 和 `tags` 区分，不需要新增类型。

### 区块

| 字段 | 说明 |
|---|---|
| `id` | 区块唯一 ID |
| `title` | 区块标题 |
| `subtitle` | 可选副标题 |
| `layout` | `hero` / `posters` / `backdrops` |
| `itemIds` | 引用 `items` 的 ID，按顺序展示 |

### 播放源匹配 `match`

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

App 应使用 `match.titles` 依次搜索播放源，归一化标题后精确匹配，多候选时用年份过滤；没有可靠匹配时应显示“未匹配播放源”，不要直接取播放源搜索的第一个结果。

注意：当前 Letv 分集页主要按 `route.title` 搜索播放源，接入该格式时需要同时把匹配逻辑扩展为 `title` / `originalTitle` / `aliases` / `year` / `match.titles`，否则这些匹配字段不会真正生效。

## 可选：条目直接包含播放地址

没有 `playurl` / `playlines` 时走已配置播放源自动匹配。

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

推荐优先级：`playurl` / `playlines` → `match` 自动匹配播放源。不要让 `playurl` 同时承担字符串和对象两种类型；首版可以只实现“无直接地址 → 自动匹配播放源”，内嵌线路作为后续可选扩展。

## 校验与限制建议

- 文件只接受数据字段，不允许 HTML / JS / 脚本 URL；
- 建议限制：JSON ≤ 2MB、条目 ≤ 2000、单字符串 ≤ 4000 字符；
- `poster` / `backdrop` 只允许 `http` / `https`；
- `sections[].itemIds` 必须引用存在的 `items`，`channels[].sectionId` 必须引用存在的 `sections`；
- 按 URL 缓存并支持手动刷新，解析失败时保留旧缓存。
