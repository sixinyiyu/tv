# Le优选 JSON 格式（`letv.curated/v1`）

用于在 Letv 中通过一个 HTTPS 地址提供“健康、可控、可定制”的精选首页。JSON 只描述数据，不包含脚本；内容由后端程序生成，元数据也由后端自动补全，前端和运营不需要手工填写全部字段。

把 JSON 放到 GitHub 后，在 App 的「Le优选」内置插件中填入 raw 地址即可，例如：

```text
https://raw.githubusercontent.com/<user>/<repo>/main/curated.json
```

> 本版本使用 `channels → subjects → widgets → items` 结构；旧的 `sections` / `channels[].sectionId` 扁平结构不再使用。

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
- `subjects` 是频道内可滚动的专题区块，`subject.type` 决定布局类型，`subject.columns` 控制网格列数。
- `widgets` 描述“这个专题展示哪一类资源”，`widgetType` 即资源组件类型。
- `items` 统一放在顶层，供多个频道、专题、组件复用，避免重复数据。
- 插件只校验 `schema`、`channels`、`items` 的结构；无效频道、专题、组件或条目会被跳过，不会阻塞整个目录。

## 2. 完整示例

```json
{
  "schema": "letv.curated/v1",
  "id": "healthy-classics",
  "name": "Le优选示例",
  "version": 1,
  "language": "zh-CN",
  "description": "电影、电视剧、纪录片与直播频道",
  "updatedAt": "2026-12-28",
  "channels": [
    {
      "id": "movie",
      "title": "电影",
      "icon": "film",
      "subtitle": "电影专题",
      "backdrop": "https://example.com/backdrops/movie-channel.jpg",
      "subjects": [
        {
          "id": "featured",
          "title": "年度推荐",
          "subtitle": "编辑精选",
          "type": "hero",
          "widgets": [
            {
              "id": "w-featured",
              "widgetType": "movie",
              "itemIds": ["spirited-away", "shawshank"]
            }
          ]
        },
        {
          "id": "2026-movie",
          "title": "2026 年度电影榜单",
          "subtitle": "编辑精选 · 一行三列",
          "type": "grid",
          "columns": 3,
          "ranked": true,
          "widgets": [
            {
              "id": "w-movies",
              "widgetType": "movie",
              "itemIds": ["shawshank", "spirited-away", "interstellar"]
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
          "type": "grid",
          "columns": 2,
          "widgets": [
            {
              "id": "w-earth",
              "widgetType": "tv",
              "itemIds": ["planet-earth", "our-planet"]
            }
          ]
        },
        {
          "id": "intro-text",
          "title": "栏目说明",
          "type": "grid",
          "widgets": [
            {
              "id": "w-text",
              "widgetType": "text",
              "text": "这里是由后端生成的纪录片专区。"
            }
          ]
        },
        {
          "id": "classic-categories",
          "title": "按类型浏览",
          "type": "grid",
          "columns": 2,
          "widgets": [
            {
              "id": "w-tiles",
              "widgetType": "tiles",
              "tiles": [
                { "title": "自然", "icon": "sparkles", "page": "channel:documentary" },
                { "title": "全部纪录片", "list": "subject:documentary:nature" }
              ]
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
          "type": "grid",
          "columns": 4,
          "widgets": [
            {
              "id": "w-cctv",
              "widgetType": "live",
              "itemIds": ["cctv1"]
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
      "backdrops": ["https://example.com/backdrops/planet-earth-2.jpg"],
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
    },
    {
      "id": "our-planet",
      "kind": "tv",
      "title": "我们的星球",
      "originalTitle": "Our Planet",
      "year": 2019,
      "rating": 9.3,
      "poster": "https://example.com/posters/our-planet.jpg",
      "genres": ["纪录片", "自然"],
      "countries": ["英国"],
      "episodeCount": 8,
      "badges": ["4K"]
    },
    {
      "id": "shawshank",
      "kind": "movie",
      "title": "肖申克的救赎",
      "year": 1994,
      "rating": 9.7,
      "badges": ["经典"],
      "playurl": "https://example.com/video/shawshank.m3u8",
      "headers": { "Referer": "https://example.com/" }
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
      "ids": { "douban": "1291561", "tmdb": "129", "imdb": "tt0245429" }
    },
    {
      "id": "cctv1",
      "kind": "live",
      "title": "CCTV-1 综合",
      "group": "央视",
      "logo": "https://example.com/logos/cctv1.png",
      "streams": [
        { "name": "高清", "url": "https://example.com/live/cctv1-hd.m3u8" },
        { "name": "标清", "url": "https://example.com/live/cctv1-sd.m3u8", "headers": { "Referer": "https://example.com/" } }
      ]
    }
  ]
}
```

## 3. 顶层字段

| 字段 | 必填 | 说明 |
|---|---|---|
| `schema` | 是 | 固定为 `letv.curated/v1` |
| `channels` | 是 | 频道列表 |
| `items` | 是 | 顶层内容库 |
| `id` | 否 | 目录标识，建议填写，便于后端缓存与排错 |
| `name` | 否 | 目录名称，建议填写 |
| `version` | 否 | 目录内容版本号，建议每次更新递增 |
| `language` | 否 | 默认语言，例如 `zh-CN` |
| `description` | 否 | 目录说明 |
| `updatedAt` | 否 | 最后更新时间（ISO 日期或时间戳） |
| `schedule` | 否 | 整个目录的显示时段（家长模式），格式见下文；不填表示始终显示 |

> 当前插件只校验 `schema`、`channels`、`items`；除 `schedule` 外的其余顶层字段为元数据保留字段，不参与渲染。

## 4. 频道 `channels[]`

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 频道 ID；全局唯一，重复 ID 只保留第一个 |
| `title` | 是 | 左侧菜单显示名 |
| `icon` | 否 | 图标名；支持 `home` / `search` / `user` / `play` / `pause` / `star` / `history` / `refresh` / `grid` / `list` / `server` / `gear` / `alert` / `more` / `tv` / `film` / `clapper` / `sparkles` / `mic` / `heart` / `sun` / `bolt` / `rocket` / `smile` / `ghost` / `globe` / `lock`；不填或不在列表中时按标题推断 |
| `subtitle` | 否 | 频道副标题，显示在频道页 |
| `description` | 否 | 频道说明，显示在频道页 |
| `backdrop` | 否 | 频道页背景图；仅使用合法的 `http` / `https` 地址 |
| `subjects` | 是 | 专题列表；过滤后为空时该频道不会出现在菜单中 |
| `schedule` | 否 | 频道的显示时段（家长模式），格式见下文；不填表示始终显示 |

### 家长模式 / 时段显示

顶层目录和每个频道都可以配置可选的 `schedule`，用于控制资源只在指定星期或时间段显示：

```json
"schedule": {
  "days": ["sat", "sun"],
  "start": "08:00",
  "end": "21:00"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `days` | 否 | 允许显示的星期：数字 `0`–`6`（`0` = 周日）或英文缩写/全称（`sun`…`sat`、`sunday`…`saturday`），也支持 `weekend`（周六日）、`weekday`（周一至周五）、`daily`（每天）；不填表示每天 |
| `ranges` | 否 | 多个允许时间段数组，例如 `[{ "start": "13:20", "end": "14:00" }, { "start": "19:00", "end": "20:10" }]`；配置了 `ranges` 时忽略 `start` / `end` |
| `start` | 否 | 单个时间段的开始时间 `HH:mm`，包含；默认 `00:00` |
| `end` | 否 | 单个时间段的结束时间 `HH:mm`，不包含；默认 `24:00`；`end` 小于 `start` 时表示跨午夜 |

- `start` / `end` 适合只有一个时间段的情况；同一天需要多个时间段（例如午休 13:20–14:00 和晚上 19:00–20:10）时使用 `ranges`。
- 配置在频道上的 `schedule` 只控制该频道及其资源；配置在顶层目录上的 `schedule` 控制整个 Le优选 目录。
- 时间按设备本地时区计算；允许时间段开始时频道出现，所有时间段结束后频道从导航隐藏，若当前正在查看该频道会自动返回首页。
- 频道隐藏后，其专属资源不会出现在频道页、首页、搜索结果或详情页中；同时属于其他可见频道的资源仍会显示。
- `schedule` 格式无效时按未配置处理（不隐藏内容）。
- 这是数据侧控制：家长/运营通过修改 Le优选 JSON（或后端生成逻辑）设置，客户端没有可直接关闭的开关。

例如只允许某个频道在周末显示（在频道对象中加 `schedule`）：

```json
"schedule": { "days": ["sat", "sun"] }
```

例如只允许工作日晚上 18:30–20:30 显示（单个时间段）：

```json
"schedule": {
  "days": ["mon", "tue", "wed", "thu", "fri"],
  "start": "18:30",
  "end": "20:30"
}
```

例如每天只在 19:00–20:10 显示：

```json
"schedule": {
  "ranges": [{ "start": "19:00", "end": "20:10" }]
}
```

例如每天 13:20–14:00 和 19:00–20:10 两个时间段显示：

```json
"schedule": {
  "ranges": [
    { "start": "13:20", "end": "14:00" },
    { "start": "19:00", "end": "20:10" }
  ]
}
```

例如只在周末的 13:20–14:00 和 19:00–20:10 显示：

```json
"schedule": {
  "days": ["sat", "sun"],
  "ranges": [
    { "start": "13:20", "end": "14:00" },
    { "start": "19:00", "end": "20:10" }
  ]
}
```

## 5. 专题 `subjects[]`

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 专题 ID，同一频道内唯一 |
| `title` | 是 | 专题标题 |
| `subtitle` | 否 | 专题副标题；会带入该专题的每个组件区块 |
| `type` | 否 | 布局类型：`hero` / `grid` / `list`；不填或未知值按 `grid` 处理 |
| `columns` | 否 | 网格列数 1～4，默认 4；仅 `type=grid` 或未知类型生效，小数会取整，超出范围会收敛到 1～4 |
| `ranked` | 否 | `true` 时在可播放布局（`hero` / `grid` / `list`）上显示排名序号；`live` / `text` / `tiles` 不生效 |
| `widgets` | 是 | 资源组件列表，至少一个有效组件 |

### `type` 可选值

| `type` | 含义 | 布局 |
|---|---|---|
| `hero` | 大图焦点 | 单张主视觉，可切换多张 |
| `grid` | 网格卡片 | 按 `columns` 分列，每行 1～4 个 |
| `list` | 列表 | 纵向紧凑列表 |

`type` 只表达布局语义，**不要把列数写进类型名**。例如一行三列使用：

```json
{ "type": "grid", "columns": 3 }
```

兼容说明：旧的 `row-1` / `row-2` / `row-3` / `row-4` 仍会被解析为对应列数的网格，但文档和示例只推荐 `grid` + `columns` 写法。

### 单组件与多组件

- **单 widget**：该组件的条目按 `subject.type` 展示；`type=grid` 时按 `subject.columns` 分列。
- **多 widget**：每个 widget 都是专题内的子块，标题优先取 `widget.title`，为空时使用 `subject.title`；布局沿用 `subject.type` / `subject.columns`，但 `widgetType` 为 `live` / `text` / `tiles` 时会改用对应专用布局。
- `widgetType=movie` / `tv` 使用 `subject.type`（`hero` / `grid` / `list`）的布局。
- `subject.ranked: true` 时，仅 `movie` / `tv` 的专题组件显示排名。

## 6. 资源组件 `widgets[]`

`widgetType` 就是资源组件类型，**不再使用 `resourceType` 字段**。

| 字段 | 必填 | 说明 |
|---|---|---|
| `id` | 是 | 组件 ID，同一专题内唯一 |
| `title` | 否 | 多组件专题的子块标题；单组件时会被忽略，统一使用专题标题 |
| `widgetType` | 是 | 资源组件类型，见下表；不区分大小写 |
| `itemIds` | 否 | 引用顶层 `items[].id`，按顺序展示 |
| `text` | 否 | `widgetType=text` 时的文字内容 |
| `tiles` | 否 | `widgetType=tiles` 时的分类入口数组，见下文 |

### `widgetType` 可选值

| `widgetType` | 资源类型 | 数据来源 |
|---|---|---|
| `movie` | 电影 | `items` 中 `kind=movie` 的条目 |
| `tv` | 电视剧 | `items` 中 `kind=tv` 的条目 |
| `live` | 直播 | `items` 中 `kind=live` 的条目 |
| `text` | 文字 | 组件自身的 `text`；未填写时可按 `itemIds` 取条目的 `text` / `content` |
| `tiles` | 分类入口 | 组件自身的 `tiles` |

- `widgetType` 与 `itemIds` 中条目的 `kind` 必须匹配；不匹配或不存在的条目会被忽略。
- `text` 组件的取值为：`widget.text` 优先；为空时把 `itemIds` 对应条目的 `text` 或 `content` 用空行拼接。取不到任何文字时该组件不显示。
- `tiles` 组件不依赖 `items`。
- `live` 组件会忽略 `subject.type`，固定使用直播布局，并按 `subject.columns` 显示列数。
- 同一 `itemId` 可以在多个组件中出现，顶层 `items` 只需定义一次。

### `tiles` 子项

```json
{
  "title": "自然",
  "icon": "sparkles",
  "page": "channel:documentary"
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `title` | 是 | 入口显示名 |
| `icon` | 否 | 图标名，取值同频道 `icon`；不在支持列表时忽略 |
| `page` | 否 | 打开一个 `Catalog.page`，格式为 `channel:<channelId>` |
| `list` | 否 | 打开一个 `Catalog.list`，格式为 `subject:<channelId>:<subjectId>` |

- `page` 与 `list` 至少填一个；两者都为空时该入口会被忽略。
- 示例中的 `subject:documentary:nature` 对应 `channel id=documentary`、`subject id=nature`。

## 7. 内容库 `items[]`

### 公共字段

- 必填：`id`、`kind`（`movie` / `tv` / `live`）、`title`。
- 重复 `id` 只保留第一个；无效条目会被跳过。
- **这是最小必填集合**：其余字段由后端程序补全，缺失时不应阻塞展示或播放。
- 没有 `kind=movie/tv` 的 `itemIds` 不会进入普通视频专题；`kind=live` 只用于 `widgetType=live`。

### 影视条目（`kind = movie | tv`）

常用可选字段：

- 列表/卡片展示：`originalTitle`、`year`、`rating`（数字）、`poster`、`backdrop`、`logo`、`subtitle`、`overview`、`badges`（最多展示前 6 个）
- 详情补充：`aliases`、`genres`、`countries`、`runtime`、`episodeCount`（数字，需大于 0）、`directors`、`cast`、`backdrops`、`ids`、`seasons`
- 直接播放：`playurl` / `playlines`（见第 9 节）、`headers`（配合 `playurl`）、`action`（见第 10 节）

`directors` / `cast` 的每一项可写成字符串，或：

```json
{ "name": "David Attenborough", "role": "旁白", "avatar": "https://example.com/avatar.jpg" }
```

`seasons` 的有效字段：

| 字段 | 必填 | 说明 |
|---|---|---|
| `number` | 是 | 季序号，正数 |
| `title` | 否 | 季标题 |
| `year` | 否 | 年份 |
| `episodeCount` | 否 | 集数，正数 |
| `poster` | 否 | 季海报 |

纪录片、科普、动画仍使用 `movie` / `tv`，通过 `genres`、`badges` 区分，不新增类型。

### 直播条目（`kind = live`）

| 字段 | 必填 | 说明 |
|---|---|---|
| `group` | 否 | 分组，例如 `央视` / `卫视` |
| `logo` | 否 | 台标图片地址；未填时回退使用 `poster` |
| `streams` | 是（或 `playurl`） | 直播线路数组；没有任何有效线路时该条目会被跳过 |
| `streams[].name` | 否 | 线路名，例如 `高清` / `标清` |
| `streams[].url` | 是 | 直播媒体地址（HLS / FLV 等，由播放器决定支持格式） |
| `streams[].headers` | 否 | 请求头，例如 `Referer` |
| `playurl` | 否 | 只有一条线路时的字符串简写 |
| `headers` | 否 | 直接配合 `playurl` 使用的请求头 |

直播频道点击后直接播放，不进入详情页。

## 8. 播放源匹配（当前实现）

没有 `playurl` / `playlines` 的影视条目进入详情页后，点击播放时会按以下优先级尝试：

1. 资源自带播放地址（`playurl` / `playlines`）直接播放。
2. 没有自带地址时，复用该条目观看历史里保存的上次播放地址；播放失败会自动回到分集页重新匹配，不影响直链失败时不回退的规则。
3. 仍不可用时进入分集页，按条目标题搜索所有已配置播放源。

分集页的匹配规则：

- 依次使用标题的基础名（`地球脉动 第一季` 会先搜 `地球脉动`）、完整标题、`originalTitle`、`aliases` 作为搜索关键词，最多 4 个。
- 原生评分会接受规范化标题完全匹配、原始标题/别名匹配，以及忽略“第 N 季 / 第 N 部 / Season N / 尾随年份”差异的标题匹配；两个明确不同的季数不会互相匹配。
- `year`、`kind`、`people` 用于加分排序，不再作为硬性门槛（很多播放源搜索结果不带年份或类型）；外部 ID 冲突会拒绝。
- 单个播放源的搜索结果没有通过评分时直接忽略，不再回退使用该源第一条结果，避免把无关条目当成匹配。
- 分集页会边搜索边展示结果：每个播放源完成“搜索 → 详情”后立即追加到页面，不会等待所有播放源结束；页面会显示匹配进度。
- 详情加载后还会校验集数：优先使用目录详情里的季/总集数，没有时按多个播放源的集数共识判断；集数明显跑偏的来源（例如 8 集对 1000 集）会被过滤并提示过滤数量。
- 每个播放源匹配到的线路都会展示在分集页供用户选择，不会自动开始播放；所有播放源都没有结果时显示“未匹配播放源”。
- 当前版本**不读取** JSON 里的 `match`、`match.titles`、`match.year`、`match.strictYear` 等字段；匹配元数据来自条目详情。

## 9. 直接播放：`playurl` / `playlines`

有资源地址的条目应直接播放。

单条直链使用字符串 `playurl`，可同时提供条目级 `headers`：

```json
{
  "playurl": "https://example.com/video/planet-earth-01.m3u8",
  "headers": { "Referer": "https://example.com/" }
}
```

多线路、多集或需要单集请求头时使用 `playlines`：

```json
"playlines": [
  {
    "name": "线路1",
    "episodes": [
      {
        "name": "第1集",
        "url": "https://example.com/video/planet-earth-01.m3u8",
        "headers": { "Referer": "https://example.com/" }
      },
      {
        "url": "https://example.com/video/planet-earth-02.m3u8"
      }
    ]
  }
]
```

- `playlines[].name` 可为空；没有有效 `episodes` 的线路会被忽略。
- `episodes[]` 的元素可以是字符串（直接作为 URL），也可以是 `{ url, name?, headers? }`；`url` 为空会被忽略。
- 同时提供 `playurl` 和 `playlines` 时，`playurl` 会作为“线路1 / 正片”排在最前。
- 不要让 `playurl` 同时承担字符串和对象两种类型。
- 直链失效时由 App 提示播放失败，不回退到播放源猜标题。

## 10. 点击行为与 `action`

默认 `action: "auto"`，按条目自身能力分流：

| 场景 | 行为 |
|---|---|
| 影视条目有 `playurl` / `playlines` | 直接播放；多线路多集进入选集/线路 |
| 影视条目没有播放地址 | 进入详情页，再按标题匹配播放源 |
| 直播条目 | 直接播放；多线路可切换 |
| 「查看全部」 | Le优选专题的条目已全部内联展示（`list` 列表布局也不显示），不再显示该入口；`tiles[]` 中的 `list` 分类入口不受影响 |

可选覆盖字段 `action`（不区分大小写）：

| `action` | 行为 |
|---|---|
| `auto`（默认） | 按上表自动判断 |
| `play` | 有地址时直接播放；没有地址时仍走详情/匹配 |
| `detail` | 影视条目总是进入详情页（即使有地址）；进入详情页后点击播放仍优先使用自带地址；直播条目不受影响 |

## 11. 后端元数据补全

运营/目录提供方只需填写最小字段，**补全由后端程序自动完成**，不是人工逐条编辑，也不是 App 内插件在线补全：

1. JSON 中显式写出的字段优先级最高；只补空，不覆盖已有值。
2. 其次读本地缓存的补全结果。
3. 有 `ids.douban` / `ids.tmdb` 时查对应详情补全。
4. 否则用 `title` + `aliases` + `year` 搜索匹配后补全。
5. 仍缺失时，用播放源返回的元数据兜底。
6. 仍无法补全时保留占位或隐藏该条，不阻塞页面和播放。

置信度低的结果宁可不用，也不要写入错误的海报、简介或年份。补全失败不影响 Le优选渲染；插件只展示 JSON 中实际提供的数据，缺失字段不会在 App 端自动生成。

不支持通用筛选（年代 / 国家 / 类型）：当前 App 和内置数据源没有该能力，本期明确不做；分类入口用 `tiles` + 固定专题表达即可。

## 12. 校验、缓存与限制

- JSON 必须是数据，不允许 HTML / JS / 脚本 URL。
- `schema` 必须严格等于 `letv.curated/v1`。
- `channels`、`items` 必须是数组；顶层结构不合法时整份目录报错。
- `channels[].id` 重复时只保留第一个；`channels[]` 缺少 `id` / `title` 或过滤后没有有效专题时会被跳过。
- `subjects[]` 缺少 `id` / `title` 会被跳过；`widgets[]` 缺少有效 `id`、`widgetType` 或没有有效内容时会被跳过。
- `widgets[].itemIds` 中不存在或 `kind` 与 `widgetType` 不一致的条目会被忽略，不会导致整份目录失败。
- 按 URL 缓存 300 秒；刷新失败时保留上一次成功的缓存。没有单独的“强制刷新”接口时会按 TTL 自动刷新。
- 列表和搜索分页每页 20 条。
- `backdrops`、频道 `backdrop` 只保留合法的 `http` / `https` 地址；`poster`、`logo`、`streams[].url` 等 URL 建议统一使用 `http` / `https`，由对应渲染/播放器校验。
- 建议限制：JSON ≤ 2MB、条目 ≤ 2000、单字符串 ≤ 4000 字符；这些是后端生成与发布时的建议约束，插件不负责按此截断。
- `match` 字段当前不生效，后端无需为该字段浪费时间补全；后续若宿主支持，再按新约定写入。
