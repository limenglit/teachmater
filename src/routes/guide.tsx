import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, BookOpen } from 'lucide-react';
import GuidePoster from '@/components/GuidePoster';

const sections = [
  {
    id: 'quickstart', title: '01 · 第一次使用：一节课的完整流程',
    intro: '教创搭子 TeacherMate 将名单、课堂组织、互动与留档集中在一个工作台。建议先跑通下面这条主线，再逐步使用更多工具。',
    steps: ['电脑端打开 teachermate.org.cn，登录自己的账号。需要云端保存的活动，请先确认登录状态。', '课前：从班级库加载名单，或在左侧学生名单中粘贴、导入名单；核对人数、姓名与学号。', '组织课堂：分组或建队，再按现场教室布局排座；为排座成果命名并保存历史。', '课中：发起签到，用白板收集内容，穿插随机点名、测验、投票和讨论。', '课后：导出需要的名单、座位图与活动记录，检查保存结果，按班级与课次归档。'],
    note: '教师端推荐使用较新的 Edge、Chrome 或 Safari。复杂排座与打印建议在电脑上完成；手机适合扫码参与和轻量操作。网络、系统版本与浏览器权限仍会影响体验。',
  },
  {
    id: 'workspace', title: '02 · 认识界面与账号',
    intro: '主页顶部是功能导航，左侧是当前工作区名单，中间是所选功能。设置与语言选择之间的书本图标可随时打开本指南。',
    steps: ['在设置中调整主题、字体与文字大小；使用语言按钮选择界面语言。本指南目前为中文版。', '用自己的账号登录，确认账号状态；需要审核或权限的功能，以页面提示为准。', '左侧名单是当前课堂的工作名单，不等于所有班级的全部学生；进入不同功能前先核对人数。', '各页面的“按班级筛选”只作用于该页面，不是全站统一班级切换。'],
    note: '在共用教室电脑上使用后及时退出账号，避免他人访问班级与课堂资料。',
  },
  {
    id: 'classes', title: '03 · 班级库与名单导入',
    intro: '班级库左侧只负责学院、班级目录；右侧负责当前班级的名单业务。',
    steps: ['打开班级库，添加学院和班级，或在目录中选择已有班级。', '在右侧点击“导入名单”。在弹窗中下载该班模板，选择文件上传或文本粘贴，按模板填写学号、姓名等字段。', '查看导入预览，核对空行、重名、学号及追加/覆盖、去重选项，再确认导入；长名单在中间区域滚动，底部按钮保持可用。', '点击“加载到名单”，将选中班级用于本次课堂；点击“导出名单”留存该班数据。', '也可直接从左侧学生名单的导入入口粘贴姓名。剪贴板读取失败时，使用手动粘贴。'],
    note: '名单修改后，已有分组、建队与普通教室座位会尽量保留原安排：改名同步、删除移除，新学生进入待分配区，不会为了新增人员重新打乱全部安排。',
  },
  {
    id: 'groups', title: '04 · 随机点名、分组与建队',
    intro: '先载入完整名单，再选择抽取或组织方式。',
    steps: ['随机点名可使用不同展示方式；需要不重复抽取时，核对剩余数量，并在新一轮活动前重置。', '分组、建队先自动生成，再拖拽微调；左侧名单可拖入目标组或队。', '点击成员的星标设置组长或队长；同组调序保留领导标识，跨组移动不保留原组领导身份。', '新增学生可从待分配区补入；打印或导出前核对组名、成员与星标。', '使用扫码查组/队入口时，让学生输入姓名并选择联想结果，重名者需仔细核对。'],
    note: '智能骰子基于分组或建队抽取时，抽的是整组或整队，而非单个学生。',
  },
  {
    id: 'seating', title: '05 · 座位编排与智慧教室加座',
    intro: '座位模块支持普通教室、智慧教室、计算机房、宴会厅、会议室、音乐厅与自定义布局。选择与现场一致的场景。',
    steps: ['先设置行列、桌型、每桌人数、走道、门与关闭座位；检查可用容量是否足够。', '执行自动排座后，拖拽调整个别学生；不要把“已载入名单人数”误认为“已落座人数”。', '智慧教室的八人方桌采用圆角胶囊座位；在“边区加座”设置左侧、右侧、后方无桌独立椅。', '人数超出正桌容量时，可一键补齐加座；自动排座先坐正桌，多余人员按左、右、后方顺序进入独立椅。', '名称输入框位于“保存历史”按钮前。输入清晰的活动名称后保存，并检查是否提示云端成功。'],
    note: '刚从班级库加载新名单时，普通教室的旧草稿不应替换新名单；不匹配的旧占座会清空，但房间结构保留。手动恢复历史则是明确恢复旧安排，请先确认目标记录。',
  },
  {
    id: 'zones', title: '06 · 会场分区：多个班级同场落座',
    intro: '适用于同一会场按指定区域安排多个班级，不必把全部人员混为一个班。',
    steps: ['在普通教室打开“会场分区”，建立区域并绑定对应班级。', '在主座位图或缩略图拖拽框选；使用 Ctrl（Mac 为 ⌘）加单击，在边界外增选、边界内移除单个座位。', '核对每区班级人数、有效容量、关闭座位与区域重叠；容量不足时使用自动补足或手动调整。', '按区排座，检查彩色边界、区号、学生姓名以及通道；保留需要锁定的人工安排。', '导出分区入场座位表，按区域、班级和排数分页；需要时下载每区或每班独立 PDF。'],
    note: '手机没有 Ctrl 键，精细划区建议在电脑上完成。分区容量核对不能代替现场消防、疏散与通行检查。',
  },
  {
    id: 'history', title: '07 · 历史保存、云端同步与恢复',
    intro: '七种排座场景的历史保存会携带当前班级信息；历史可按班级筛选，也可勾选“全部班级”。旧的无班级记录仍可查看。',
    steps: ['保存后阅读结果：云端成功才代表可跨设备访问；“仅保存在本机”不代表已经上云。', '未登录或网络失败时，本机可能保留副本。回到原设备，登录并重新打开对应座位场景，系统会尝试增量补传。', '找不到记录时，先检查是否使用同一账号、同一场景，再查看“全部班级”。', '选择历史并恢复；带班级信息的场景会按恢复规则载入对应名单，读取失败时按提示处理，不要反复覆盖保存。', '恢复后重新检查人数、座位与名称，并重新生成需要的查座或签到二维码。'],
    note: '本地与云端历史会合并去重，云端列表不会直接抹掉本机独有记录。但清理浏览器数据、无痕窗口关闭或更换设备可能丢失尚未上云的副本。以往真实签到记录不会因恢复另一张座位图而被改写。',
  },
  {
    id: 'checkin', title: '08 · 普通签到、座位签到与扫码查座',
    intro: '签到记录出勤，扫码查座帮助寻找位置；两者用途不同。',
    steps: ['普通签到：创建会话、设置时长，展示二维码；学生扫码输入姓名并提交。', '座位签到：先完成排座，再创建签到会话；签到候选名单来自已占用座位。', '现场漏签可由教师补签；进行中和结束后均可补签，记录中标明补签。', '扫码查座：核对活动名称后生成查座二维码；学生输入姓名，查看座位、分组/队伍等信息，并按需要使用语音播报。', '独立椅会明确显示“左侧/右侧/后方加座X号”，不应按桌号寻找；核对统计时以真实签到流水为准。'],
    note: '学生看到加载提示时先保持页面打开。失败可按页面提示重试；二维码过期或会话结束时，请教师核对状态。重名者应结合学号、班级与座位信息核对身份。',
  },
  {
    id: 'board', title: '09 · 白板互动与学生提交',
    intro: '教师创建白板并分享对应二维码，学生在手机提交文字、图片等内容，教师端展示卡片。',
    steps: ['创建白板，设置明确的名称与任务要求；确认电脑上当前展示的就是该白板。', '让学生扫描该白板二维码，填写姓名和内容；选择照片后等待上传完成。', '上传完成不等于已发布，学生还需点击发布并确认成功提示。', '教师端查看新卡片并开展讲评；网络重连时页面会补拉内容，仍看不到时核对白板名称和学生发布结果。', '按白板提供的导出或归档选项保存需要的素材；含学生个人信息的资料仅分享给必要人员。'],
    note: '手机文件权限、账号要求和上传限制以页面提示为准。鸿蒙或微信内选图异常时，可尝试“仅选照片”入口或独立浏览器；不要重复点击发布制造重复内容。',
  },
  {
    id: 'quiz', title: '10 · 测验、公式与 AI 辅助',
    intro: '测验可用于课中快速检测；AI 生成内容应由教师审核后再发布。',
    steps: ['准备或生成题目，核对题干、选项、正确答案与解析。数学、物理、化学题可使用公式编辑器与公式块。', '预览公式显示和题目内容，再发起测验并让学生扫描本次会话二维码。', '学生完成答题并提交，教师查看结果；不要将未提交答案当作已完成记录。', 'AI 可用于出题、图示、PPT 等辅助工作，具体入口与可用权限以当前界面为准。', '默认注册用户每日免费 AI 次数为 3 次；充值或管理员授予的总次数在每日免费次数用尽后使用，不按天重置，到期日以账号显示为准。'],
    note: 'AI 结果可能存在知识或格式错误，特别是计算题、公式和专业内容。发布前人工核验，不把生成结果直接视为标准答案。',
  },
  {
    id: 'toolkit', title: '11 · 工具箱与课后复盘',
    intro: '按课堂目标选工具，不必一次使用全部功能。',
    steps: ['讨论弹幕与实时投票：创建话题或投票，展示二维码，查看结果；讨论支持历史回看与报告。', '倒计时、秒表、课堂信号灯、文字放大器：用于任务限时、节奏提醒与大屏提示。', '课堂任务清单：让学生扫码打卡，查看完成进度；评分板用于小组积分累计。', '手机扫码投屏：电脑创建接收房间，手机扫码选择摄像头或照片；屏幕共享是否可用取决于设备和浏览器。', '使用辅助记忆、词库巩固知识点；在成就模块查看积分与表现，再导出需保留的课堂资料。'],
    note: 'iPhone 网页及微信内置浏览器通常无法进行整屏镜像；摄像头、麦克风、截图和录屏需要浏览器授权。关闭投屏房间后，旧连接不能继续使用。',
  },
  {
    id: 'exports', title: '12 · 导出打印与常见问题',
    intro: '导出前先看完整图面，检查长姓名、门、讲台、关闭座位、区域与索引标签。',
    steps: ['座位图可按提供的格式导出。PDF 的学生座位快速索引可独立选择“按学号排序”和“打印学号”；不选学号排序时默认按姓名拼音。', '座位图导出不含签到二维码；签到码在独立签到窗口生成。分区入场表用于现场指引，不代替签到名单。', '导出失败：确认内容加载完整，重试或刷新后再导出；不要在未保存安排时直接关闭页面。', '历史找不到：检查账号、场景、班级筛选和本机提示；只有本机副本时，必须回到原浏览器尝试补传。', '学生扫码失败：核对二维码对应活动、有效期与网络；使用页面重试，必要时换独立浏览器或由教师现场补签。', '按“班级-活动-日期”保存导出文件。分享前去除不必要的姓名、学号与联系方式，避免公开传播学生数据。'],
    note: '本指南描述当前平台的操作方式，不承诺所有终端、网络均能即时成功。页面权限与实际保存结果优先于手册描述。',
  },
];

export const Route = createFileRoute('/guide')({
  head: () => ({ meta: [
    { title: '官方用户指南 · 教创搭子 TeacherMate' },
    { name: 'description', content: '教创搭子官方用户指南：班级名单、分组建队、座位编排、会场分区、签到、白板、测验与云端历史操作说明。' },
    { property: 'og:title', content: '官方用户指南 · 教创搭子 TeacherMate' },
    { property: 'og:description', content: '从第一次开课到课堂互动与历史归档，按步骤使用教创搭子。' },
    { property: 'og:type', content: 'article' },
    { name: 'twitter:card', content: 'summary' },
  ] }),
  component: OfficialGuide,
});

function OfficialGuide() {
  return (
    <div className="h-[100dvh] overflow-y-auto bg-background text-foreground" lang="zh-CN">
      <header className="sticky top-0 z-10 border-b border-border bg-background">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 px-4 py-3 sm:px-8">
          <Link to="/" className="flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="w-4 h-4" aria-hidden="true" />返回工作台</Link>
          <span className="text-xs text-muted-foreground">TeacherMate · 中文版</span>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-8 sm:px-8 sm:py-12">
        <GuidePoster />
        <div id="official-manual" className="scroll-mt-20 border-b border-border pb-8 mb-8">
          <p className="flex items-center gap-2 text-sm text-primary mb-3"><BookOpen className="w-5 h-5" aria-hidden="true" />教创搭子 · 官方文档</p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">官方用户指南</h1>
          <p className="mt-4 max-w-2xl text-muted-foreground leading-7">从课前名单与排座，到课中扫码互动，再到课后导出留档。按真实教学流程，找到下一步操作。</p>
          <p className="mt-3 text-xs text-muted-foreground">更新：2026 年 12 月 15 日 · 面向教师与课堂组织者</p>
        </div>
        <div className="grid gap-8 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-12">
          <nav aria-label="指南目录" className="min-w-0">
            <div className="lg:sticky lg:top-20 rounded-xl border border-border bg-card p-4">
              <h2 className="text-sm font-semibold mb-3">阅读目录</h2>
              <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-1">
                {sections.map(section => <a key={section.id} href={`#${section.id}`} className="text-sm text-muted-foreground hover:text-primary rounded-md px-2 py-2 focus-visible:outline-2 focus-visible:outline-primary">{section.title}</a>)}
              </div>
            </div>
          </nav>
          <div className="min-w-0 space-y-10">
            {sections.map(section => (
              <section key={section.id} id={section.id} className="scroll-mt-20 border-b border-border pb-10">
                <h2 className="text-xl sm:text-2xl font-semibold leading-relaxed">{section.title}</h2>
                <p className="text-muted-foreground mt-3 leading-7">{section.intro}</p>
                <ol className="list-decimal pl-6 mt-5 space-y-3 text-sm sm:text-base leading-7 marker:text-primary">
                  {section.steps.map(step => <li key={step} className="pl-1">{step}</li>)}
                </ol>
                <aside className="mt-5 rounded-lg border border-border bg-muted/40 p-4 text-sm leading-7"><span className="font-medium">使用提醒：</span>{section.note}</aside>
              </section>
            ))}
            <footer className="pb-4 text-sm text-muted-foreground">需要开始操作？<Link to="/" className="text-primary underline underline-offset-4 ml-2">返回教创搭子工作台</Link></footer>
          </div>
        </div>
      </main>
    </div>
  );
}