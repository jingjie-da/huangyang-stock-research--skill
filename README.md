# A 股图解 · 个股、指数与行业研究

从一家公司到一组公司，用两套可分别安装的中文 Skill 追踪业绩、市场定价和分红。生成的 HTML 可以离线查看，也能导出数据复核。

| 你想研究什么 | 选择哪个 Skill | 从哪里开始 |
| --- | --- | --- |
| 一家企业的利润、业务结构和相对估值 | [个股研究](SKILL.md) · `$huangyang-stock-research` | [模拟银行报告](docs/bank-demo.html) · [底表说明](references/method.md) |
| 宽基、行业、红利风格或自选组合 | [指数与行业研究](skills/huangyang-index-research/SKILL.md) · `$huangyang-index-research` | [模拟组合报告](docs/index-demo.html) · [数据和运行说明](skills/huangyang-index-research/references/run.md) |

[试跑示例](#试跑示例) · [在 Codex 中使用](#在-codex-中使用) · [读懂图表](#读懂图表) · [数据与口径](#数据与口径) · [MIT 许可](LICENSE)

## 个股案例

![模拟银行总市值一年上涨 30.32%，同期滚动归母净利下降 2.84%，市盈率上升 34.13%](docs/market-vs-profit.png)

**这家模拟银行的市值上涨，主要来自估值倍数提高。** 从 2025 年 3 月到 2026 年 3 月，最近四个季度的归母净利润从 108.61 亿元降到 105.53 亿元，但市场为每元利润给出的价格从 6.36 元升到 8.53 元。

用同一时点可得的利润拆解，市值变化倍数等于利润变化倍数乘以市盈率变化倍数。按未取整数据计算，**0.9716 × 1.3413 ≈ 1.3032**。这个等式解释了涨幅的构成。要判断市场为什么愿意给出更高的倍数，还得看业务发生了什么变化。

> 三组图均由仓库中的[虚构银行数据](assets/bank-demo.json)生成，和真实证券无关。首图将两项指标换算为相对期初的变化率，报告中另有市值和利润的双轴原值图。

## 组合案例

如果三家公司的市值分别是 600、300 和 100 亿元，滚动归母利润分别是 60、15 和 −5 亿元，整体市盈率怎么算？

| 虚构样本 | 总市值（亿元） | 滚动归母利润（亿元） | 个股 PE |
| --- | ---: | ---: | ---: |
| 甲 | 600 | 60 | 10 倍 |
| 乙 | 300 | 15 | 20 倍 |
| 丙 | 100 | −5 | 亏损 |
| **合并** | **1,000** | **70** | **14.29 倍** |

把亏损的丙也纳入分子和分母，整体 PE 为 **1,000 ÷ 70 ≈ 14.29 倍**。在[模拟组合报告](docs/index-demo.html)里切换到「横向比较」，可对照仅含甲乙的组合，其整体 PE 为 **900 ÷ 75 = 12 倍**。样本范围改变，估值结论也会变化。这里演示的是固定名单合并法，实际指数的发布值需另查编制口径。

## 试跑示例

### 指数与行业

下载 [index-demo.html](docs/index-demo.html) 后用浏览器打开。也可以用 Python 3.9+ 在仓库根目录执行下列命令，从[虚构组合数据](docs/index-demo.json)重新生成报告。示例无需联网。

```sh
python -B skills/huangyang-index-research/scripts/analyze.py docs/index-demo.json index-report.html
```

真实取数需要 Python 和 curl。先阅读[运行说明](skills/huangyang-index-research/references/run.md)，按需缩小[研究配置](skills/huangyang-index-research/assets/study.json)的范围。配置只定义研究对象，不包含历史行情。使用固定名单回看时，标明名单日期和幸存者偏差。公告日模式与季度回填模式的结果应分别解读。

### 个股


**直接看成品**　下载 [bank-demo.html](docs/bank-demo.html) 后用浏览器打开。在「经营图解」查看 14 张图，在「估值分析」切换 PE、PS、PB 和股息率。还可以在「数据与来源」下载 CSV 和 JSON。

**从数据生成**　在仓库根目录运行下面这条命令，然后打开生成的 `demo.html`。只需 Node.js 18 或更高版本，运行样例无需联网或安装额外的包。

```sh
node scripts/render.cjs assets/bank-demo.json demo.html
```

## 在 Codex 中使用

两套 Skill 可以分开安装。个股入口仍在仓库根目录，兼容旧版路径。指数入口在 `skills/huangyang-index-research/`。请把需要的目录放到同一层。

| Skill | 从本仓库复制 | 用户级目标目录 |
| --- | --- | --- |
| 个股 | 根目录的 `SKILL.md`、`agents/`、`assets/`、`references/`、`scripts/`、`LICENSE` | `~/.agents/skills/huangyang-stock-research/` |
| 指数与行业 | 整个 `skills/huangyang-index-research/`，包含 `scripts/xlrd.zip` | `~/.agents/skills/huangyang-index-research/` |

如果只希望对单个项目生效，将 `~` 换成项目根目录。不要把两个同名的 `scripts/` 或 `assets/` 合并。

Windows 用户可将 `~` 换成用户主目录 `%USERPROFILE%`。确认 `SKILL.md` 位于该文件夹第一层。若没有出现新条目，重启 Codex。参阅 [Codex 使用说明](https://developers.openai.com/codex/skills/)。

**先看指数和行业**

```text
用 $huangyang-index-research 分析中证红利，以沪深300和中证银行为对照。
比较过去八年的周度 PE 分布、合计利润和市值，说明亏损成分与调样如何影响结果。
区分指数发布值和固定名单重算值，输出 HTML、数据日期、来源和下一步核验清单。
```

**再调研一家制造企业**

```text
用 $huangyang-stock-research 调研赛轮轮胎（601058）。
先查公告，再把销量、每条均价、原料采购价和毛利率放在一起看。
比较归母净利润和市值的变化，列出两家可比公司和下一季能验证判断的指标。
请交付离线 HTML、数据来源和仍缺失的字段。
```

**调研一家商业银行**

```text
用 $huangyang-stock-research 调研招商银行（600036）。
比较企业和零售贷款的余额与增速，检查存款结构、净利息收益率和拨备覆盖率。
A 股和 H 股分别计价。分股类数据不足时，注明缺口并停用相关估值。
```

## 读懂图表

### 哪块业务更大，哪块增长更快？

![模拟银行的企业和零售贷款对照。左侧为规模，右侧为同比增速。](docs/business-growth.png)

2025 年末，零售贷款余额为 **3,394 亿元**，超过企业贷款的 **2,807 亿元**。看右图，企业贷款同比增长 **9.65%**，零售贷款只增长 **2.29%**。再算年内净增额，企业贷款增加了 247 亿元，零售贷款增加了 76 亿元。规模最大的业务和贡献较多增量的业务可以不同。

换成制造企业，可以按产品或地区做同样的对照。对轮胎企业，再把销售收入拆成销量和每条均价，结合原料采购价与毛利率判断成本传导。

### 同一个估值，放在多长的历史里看？

![模拟银行 72 个月的 PE 与股息率走势，黄色虚线为均值，另两条为均值加减一个总体标准差。](docs/valuation-bands.png)

这组数据里，期末 PE 为 **8.53 倍**，接近 72 个月的均值 **8.47 倍**。只取最近 60 个月，均值降为 **7.96 倍**。比较估值前，先核对样本窗口。

黄色虚线表示均值，另两条为均值上下一个总体标准差。PE 低位和股息率高位用绿色标注。颜色只说明相对位置。看到高股息率时，还要查每股派息是否稳定、股价是否下跌。

## 数据与口径

指数的合并算法、周频估值与样本对照见[指数分析方法](skills/huangyang-index-research/references/method.md)。下表说明个股工作流。

| 研究步骤 | 使用的材料 | 可以复查的输出 |
| --- | --- | --- |
| 取数 | 公告、年报、行业经营数据、未复权收盘价和历期股本 | 原始链接、披露日与待核对行 |
| 经营分析 | 分部规模与同比、收入、利润、资产负债和分红 | 单季数据、滚动四季数据、行业经营图 |
| 估值分析 | 同期市值、当时已披露的财报、已实施分红 | 历史分位、同业对照和利润情景 |
| 交付 | 已核对的结构化数据 | 离线 HTML、可下载的 CSV 与 JSON |

- **时间对齐**　估值只使用行情日已公开的财报。季度图按报告期末呈现，价格与利润相除时再按披露日配对。
- **行业差异**　银行看息差、资产质量和拨备。实业公司看量价、成本和经营现金流。亏损期 PE 留空。
- **数据获取**　真实调研需要可用的公开来源或自备数据。采集脚本能保存给定链接的材料并筛出候选行，PDF 和关键数字仍需逐项核实。绘图脚本读取整理好的 JSON，单独输入股票代码无法生成报告。

<details>
<summary><strong>自己准备数据、绘图与导出安装包</strong></summary>

取数和导出使用 Python 3.9 或更高版本。将原始资料、临时数据和生成报告放在仓库外的工作目录。以下命令假定已创建相邻的 `work` 目录，并在其中准备好 `urls.json`。采集用的 `archive` 必须是新目录。

```sh
python scripts/collect.py ../work/urls.json ../work/archive
```

对照公告核实候选行，按[底表字段说明](references/method.md)整理 `../work/data.json`。行业数据格式见[银行和分部分析](references/operations.md)。

```sh
node scripts/render.cjs ../work/data.json ../work/report.html
python scripts/export.py ../work/huangyang-stock-research-v1.1.0.zip
```

此命令只导出个股 Skill。需要单独分享指数 Skill 时，保留整个 `skills/huangyang-index-research/` 目录及其中的第三方许可。维护首页时，请单独保留本页和 `docs/` 目录。

</details>
