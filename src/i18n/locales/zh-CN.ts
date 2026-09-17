import type { TranslationSchema } from "../types";

export const zhCN: TranslationSchema = {
  common: {
    search: "搜索",
    searchPlaceholder: "搜索工具...",
    auto: "自动",
    light: "浅色",
    dark: "深色",
    theme: "主题",
    language: "语言",
    copy: "复制",
    copied: "已复制！",
    clear: "清空",
    reset: "重置",
    download: "下载",
    upload: "上传",
    generate: "生成",
    convert: "转换",
    convertTo: "转换为 {target}",
    encode: "编码",
    decode: "解码",
    format: "格式化",
    minify: "压缩",
    input: "输入",
    output: "输出",
    actions: "操作",
    configuration: "配置",
    options: "选项",
    loading: "加载中...",
    error: "错误",
    success: "成功",
    tools: "个工具",
    categories: "个分类",
    openInNewTab: "在新标签页中打开",
    source: "源码",
    twitter: "Twitter",
  },
  nav: {
    brandTitle: "DevUtils Web",
    brandSubtitle: "本地优先工具箱",
  },
  home: {
    heroKicker: "开发者工作台",
    heroTitle: "专为日常开发打造的本地优先工具箱。",
    heroDesc:
      "格式化数据、转换文本、解码令牌、生成密钥、排查网络数据，全程在浏览器本地运行，不向服务器发送任何数据。",
    toolsCount: "{count} 个工具",
    categoriesCount: "{count} 个分类",
    browserResident: "纯本地运行",
    privacyStrip:
      "默认纯本地运行。除 DNS 查询与 IP 查询使用公开 API 外，所有数据处理均在浏览器内完成，无隐私泄漏风险。",
    viewCategory: "查看分类",
    categoryToolsCount: "{count} 个工具",
  },
  categories: {
    general: "通用",
    converters: "转换工具",
    text: "文本工具",
    formatters: "格式化工具",
    encoders: "编码 / 解码",
    generators: "生成器",
    network: "网络工具",
    cli: "命令行",
  },
  tools: {
    "basic-info": {
      title: "基础信息",
      subtitle: "查看 IP、地理位置、浏览器及设备软硬件信息",
    },
    "json-yaml": {
      title: "JSON ⇄ YAML",
      subtitle: "在 JSON 与 YAML 数据格式之间相互转换",
    },
    "number-base": {
      title: "进制转换",
      subtitle: "在二进制、八进制、十进制与十六进制间转换",
    },
    "date-converter": {
      title: "日期转换",
      subtitle: "在时间戳、ISO 8601 与本地时间格式间转换",
    },
    "unit-converter": {
      title: "单位转换",
      subtitle: "转换长度、质量、温度、面积与体积单位",
    },
    "text-toolkit": {
      title: "文本工具箱",
      subtitle: "分隔符替换、去空格、排序及大小写转换",
    },
    "string-inspector": {
      title: "字符串检查器",
      subtitle: "检查字符数、字节数、行数、Unicode 码点及不可见字符",
    },
    "text-diff": {
      title: "文本对比",
      subtitle: "逐行与字符级双栏文本差异对比",
    },
    "regex-matching": {
      title: "正则匹配",
      subtitle: "实时测试正则表达式匹配与替换",
    },
    "json-formatter": {
      title: "JSON 格式化",
      subtitle: "美化、校验与压缩 JSON 数据",
    },
    "json-csv": {
      title: "JSON ⇄ CSV",
      subtitle: "在 JSON 数组与 CSV 表格数据之间互相转换",
    },
    "sql-formatter": {
      title: "SQL 格式化",
      subtitle: "美化并规范化 SQL 查询语句",
    },
    "xml-formatter": {
      title: "XML 格式化",
      subtitle: "美化、缩进并规范 XML 文档",
    },
    "web-formatter": {
      title: "Web 代码格式化",
      subtitle: "美化或压缩 HTML、CSS 与 JavaScript 代码",
    },
    "markdown-preview": {
      title: "Markdown 预览",
      subtitle: "本地实时渲染 Markdown 并支持复制 HTML",
    },
    "html-preview": {
      title: "HTML 预览",
      subtitle: "在安全的沙箱框架中实时预览 HTML 效果",
    },
    "cron-job-parser": {
      title: "Cron 表达式解析",
      subtitle: "解析 Cron 定时表达式并生成可读中文说明",
    },
    "qr-coder": {
      title: "二维码工具",
      subtitle: "生成二维码图像与识别解析已有二维码",
    },
    "url-coder": {
      title: "URL 编解码",
      subtitle: "URL 百分号编码 (Percent-encode) 与解码",
    },
    "html-entities": {
      title: "HTML 实体编解码",
      subtitle: "编码与解码 HTML 字符实体",
    },
    "backslash-escape": {
      title: "转义字符处理",
      subtitle: "转义与反转义反斜杠转义序列",
    },
    "hex-ascii": {
      title: "Hex ⇄ ASCII",
      subtitle: "十六进制与 ASCII 文本字符串互相转换",
    },
    "base64-coder": {
      title: "Base64 编解码",
      subtitle: "Base64 文本与二进制数据编码解码",
    },
    "jwt-decoder": {
      title: "JWT 解码器",
      subtitle: "解析与查看 JSON Web Token 的 Header 与 Payload",
    },
    "certificate-decoder": {
      title: "证书解析器",
      subtitle: "在线获取或解析 PEM 格式的 X.509 证书",
    },
    "color-converter": {
      title: "颜色转换器",
      subtitle: "在 HEX、RGB 与 HSL 颜色空间之间转换",
    },
    "hash-generator": {
      title: "哈希生成器",
      subtitle: "计算 MD5、SHA-1、SHA-256、SHA-512 等常见哈希",
    },
    "uuid-generator": {
      title: "UUID 生成器",
      subtitle: "批量生成 UUID v4 通用唯一标识符",
    },
    "random-string-generator": {
      title: "随机字符串生成器",
      subtitle: "生成自定义字符集的高强度随机字符串与 Token",
    },
    "password-generator": {
      title: "密码生成器",
      subtitle: "按安全性规则生成安全随机密码",
    },
    "ssh-key-generator": {
      title: "SSH 密钥生成器",
      subtitle: "使用 WebCrypto 本地生成 Ed25519 或 RSA 密钥对",
    },
    "lorem-ipsum-generator": {
      title: "占位文本生成器",
      subtitle: "生成随机排版用 Lorem Ipsum 占位文本",
    },
    "dns-lookup": {
      title: "DNS 查询",
      subtitle: "通过 Cloudflare DoH (DNS-over-HTTPS) 查询记录",
    },
    "ip-lookup": {
      title: "IP 地理位置查询",
      subtitle: "查询任意 IP 地址的地理位置、ISP 与 ASN 信息",
    },
    "url-parser-builder": {
      title: "URL 解析器",
      subtitle: "解析 URL 结构、协议、路径与查询参数",
    },
    "http-status-codes": {
      title: "HTTP 状态码",
      subtitle: "HTTP 状态码完整速查表与标准说明",
    },
    "cli-cheatsheet": {
      title: "CLI 速查手册",
      subtitle: "Linux 与 macOS 常用命令示例速查",
    },
    "cli-builder": {
      title: "HTTP 请求构建器",
      subtitle: "快速生成 curl、wget 及 Python 代码请求",
    },
  },
  toolDetails: {
    qr: {
      modeGenerate: "生成二维码",
      modeScan: "识别二维码",
      textPlaceholder: "输入文本或网址以生成二维码...",
      textToEncode: "待编码文本",
      qrOutput: "二维码生成结果",
      enterTextForPreview: "请输入文本以预览二维码",
      uploadZoneTitle: "上传二维码图片",
      uploadZoneSubtitle: "拖拽图片至此或点击浏览选择文件",
      noQrFound: "未识别到有效的二维码。",
      downloadTitle: "下载二维码图片",
    },
    basicInfo: {
      actions: "操作",
      refreshMetrics: "刷新指标",
      geolocationTitle: "地理位置详情",
      visualMapTitle: "地图定位",
      openGoogleMaps: "在 Google 地图中打开",
      openOsm: "在 OpenStreetMap 中打开",
      coordinates: "经纬度坐标",
      noCoordinates: "暂无可用的经纬度坐标以生成地图。",
      ipAddress: "IP 地址",
      location: "所在地区",
      ispOrg: "ISP / 运营商",
      asn: "ASN",
      postalCode: "邮政编码",
      timezone: "时区",
      browserMetrics: "浏览器环境指标",
      deviceMetrics: "设备硬件指标",
      batteryMetrics: "电池状态指标",
      copyAll: "复制全部信息",
    },
    diff: {
      identical: "完全一致",
      changed: "存在差异",
      originalText: "原文本",
      changedText: "修改后文本",
      differencesFound: "发现差异",
      noDifferences: "内容完全一致，未发现差异",
      legendDelete: "已删除",
      legendInsert: "已新增",
    },
    dns: {
      hostname: "主机名 / 域名",
      recordType: "解析记录类型",
      lookupButton: "通过 Cloudflare DoH 查询",
    },
    ipLookup: {
      ipInputLabel: "IP 地址",
      ipPlaceholder: "例如 8.8.8.8，或留空以查询您当前的公网 IP",
      lookupButton: "查询 IP",
      searching: "查询中...",
      geoBlockedNoticeTitle: "地理位置请求被浏览器或广告拦截插件拦截",
      geoBlockedNoticeDesc:
        "广告拦截插件或浏览器防追踪功能拦截了 IP 地理位置接口 (ipapi.co / ipinfo.io)。已通过基础接口解析 IP，但详细地理位置暂时无法显示。",
    },
    cheatsheet: {
      platform: "系统平台",
      command: "命令名称",
      commandPlaceholder: "例如 tar, ls, grep",
      typeCommandPrompt: "输入命令名称以查看其速查手册与示例。",
    },
    statusCodes: {
      filterPlaceholder: "搜索状态码或描述...",
    },
    jwt: {
      tokenInput: "JWT 令牌",
      header: "标头 (Header)",
      payload: "有效载荷 (Payload)",
      signature: "签名 (Signature)",
    },
  },
};
