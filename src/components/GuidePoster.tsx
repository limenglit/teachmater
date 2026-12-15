import { Link } from '@tanstack/react-router';
import { QRCodeSVG } from 'qrcode.react';
import { ArrowDown, ArrowUpRight, Check, ClipboardCheck, LayoutGrid, MessagesSquare, MonitorSmartphone } from 'lucide-react';

const features = [
  { number: '01', icon: LayoutGrid, title: '空间有序，入场从容', tag: '多场景排座', text: '七种座位场景、会场划区与三向独立加座，让每个人找到自己的位置。', detail: '高清座位图 · 拼音 / 学号索引' },
  { number: '02', icon: ClipboardCheck, title: '考勤清晰，现场不慌', tag: '签到与查座', text: '扫码签到、座位指引与教师现场补签，兼顾课堂效率与真实出勤记录。', detail: '姓名联想 · 座位导航 · 记录留档' },
  { number: '03', icon: MessagesSquare, title: '让每一种想法被看见', tag: '课堂互动', text: '白板收集作业，弹幕汇聚观点，投票与测验帮助教师及时了解学习反馈。', detail: '图片提交 · 讨论回看 · AI 辅助' },
  { number: '04', icon: MonitorSmartphone, title: '轻装上课，灵活呈现', tag: '敏捷工具箱', text: '手机摄像头与照片投屏，搭配倒计时、任务清单和公式编辑，照顾课堂每个环节。', detail: '手机投屏 · 课堂计时 · STEM 公式' },
];

/** Fixed promotional content, isolated from the homepage and the manual chapters. */
export default function GuidePoster() {
  return (
    <section aria-label="教创搭子推广海报" className="mb-12 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-sm">
      <div className="px-6 pt-7 sm:px-10 sm:pt-9">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-5">
          <div className="flex items-center gap-3"><span className="text-xl font-semibold tracking-tight">教创搭子</span><span className="border-l border-border pl-3 text-sm tracking-wide text-muted-foreground">TeacherMate</span></div>
          <span className="text-xs tracking-widest text-primary">课堂组织 · 互动 · 留档</span>
        </div>
        <div className="grid items-center gap-8 py-9 sm:py-12 lg:grid-cols-[minmax(0,1fr)_220px]">
          <div className="min-w-0">
            <p className="mb-4 text-xs font-medium tracking-[0.18em] text-muted-foreground">为教师与课堂组织者而设计</p>
            <h2 className="text-3xl font-semibold leading-[1.3] tracking-tight sm:text-5xl">重构课堂秩序，<br /><span className="text-primary">让教学专注发生。</span></h2>
            <p className="mt-5 max-w-xl text-sm leading-7 text-muted-foreground sm:text-base">从名单与排座，到签到与互动。<br />把课堂的繁琐留给工具，把时间还给教学。</p>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
              {['浏览器直接使用', '课前课中课后贯通', '电脑与手机协同'].map(text => <span key={text} className="inline-flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />{text}</span>)}
            </div>
          </div>
          <div aria-hidden="true" className="hidden rounded-xl border border-border bg-background p-5 lg:block">
            <div className="mb-5 flex justify-between text-[10px] text-muted-foreground"><span>课堂，一目了然</span><span className="text-primary">●</span></div>
            <div className="mx-auto mb-4 w-20 rounded-md bg-primary/10 py-1 text-center text-[10px] text-primary">讲台 / 大屏</div>
            <div className="grid grid-cols-3 gap-2">{Array.from({ length: 18 }, (_, index) => <div key={index} className={`h-5 rounded border ${index < 6 ? 'border-primary/30 bg-primary/10' : index < 12 ? 'border-border bg-secondary' : 'border-primary/20 bg-accent/50'}`} />)}</div>
            <div className="mt-5 border-t border-border pt-3 text-center text-[10px] tracking-widest text-muted-foreground">每一个位置 · 每一次参与</div>
          </div>
        </div>
        <div className="grid gap-3 border-y border-border py-5 text-sm sm:grid-cols-[1fr_auto_1fr] sm:items-center">
          <p className="text-muted-foreground">告别表格反复切换、名单逐一核对</p>
          <ArrowUpRight className="hidden h-5 w-5 text-primary sm:block" aria-hidden="true" />
          <p className="font-medium sm:text-right">在一个工作台，串起完整课堂流程</p>
        </div>
        <div className="grid gap-x-8 gap-y-7 py-8 sm:grid-cols-2">
          {features.map(({ number, icon: Icon, title, tag, text, detail }) => (
            <div key={number} className="min-w-0">
              <div className="mb-3 flex items-center gap-2 text-primary"><Icon className="h-5 w-5" aria-hidden="true" /><span className="text-xs font-medium">{tag}</span><span className="ml-auto font-mono text-xs text-muted-foreground">{number}</span></div>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{text}</p>
              <p className="mt-3 text-xs text-primary">{detail}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="grid items-center gap-6 border-t border-border bg-muted/40 px-6 py-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:px-10">
        <div className="min-w-0">
          <p className="text-lg font-medium">下一节课，从容开始。</p>
          <p className="mt-2 break-all text-sm text-muted-foreground">官方网址 · teachermate.org.cn</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/" className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm text-primary-foreground hover:opacity-90">进入课堂工作台<ArrowUpRight className="h-4 w-4" aria-hidden="true" /></Link>
            <a href="#official-manual" className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm hover:bg-muted">阅读使用指南<ArrowDown className="h-4 w-4" aria-hidden="true" /></a>
          </div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">投屏能力与扫码体验取决于设备、浏览器权限及网络条件。</p>
        </div>
        <div className="flex items-center gap-3 sm:flex-col sm:gap-2">
          <div className="rounded-lg border border-border bg-background p-2 text-foreground" role="img" aria-label="教创搭子官网二维码"><QRCodeSVG value="https://teachermate.org.cn" size={88} fgColor="currentColor" bgColor="transparent" level="M" /></div>
          <p className="text-xs text-muted-foreground">手机扫码访问官网</p>
        </div>
      </div>
    </section>
  );
}