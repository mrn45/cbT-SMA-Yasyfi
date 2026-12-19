import { useState, useEffect, useCallback } from 'react';
import { useApp } from '../lib/context';
import { 
  Layers, LogOut, Menu, X, LayoutDashboard, Users,
  GraduationCap, Target, FileText, PieChart, Settings,
  Radio, PenTool, Scale, BookOpen, Activity, CreditCard, Eye,
  ClipboardCheck
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { AdminHome } from './AdminHome';
import { StudentHome } from './StudentHome';
import { PengawasHome } from './PengawasHome';
import { GenericView } from './GenericView';
import { SettingsView } from './SettingsView';
import { ExamRoom } from './ExamRoom';
import KatrolNilaiAsli from './KatrolNilaiAsli';
import { KartuUjianView } from './KartuUjianView';
import PreviewSoalView from './PreviewSoalView';
import { AdminTeacherProgressView } from './AdminTeacherProgressView';
import { Ujian } from '../types';

export function Dashboard() {
  const { user, settings, logout } = useApp();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState('home');
  const [currentTime, setCurrentTime] = useState(new Date());

  // Exam specific state
  const [activeExam, setActiveExam] = useState<Ujian | null>(null);

  const handleCompleteExam = useCallback(() => {
    setActiveExam(null);
  }, []);

  useEffect(() => {
    if (activeExam) return;
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, [activeExam]);

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
  
  // Lock Dashboard UI when exam is active
  if (activeExam) {
    return <ExamRoom exam={activeExam} onComplete={handleCompleteExam} />;
  }

  // Menus configuration
  const menusAdmin = [
    { id: 'home', icon: LayoutDashboard, label: 'Dashboard Admin' },
    { type: 'label', label: 'Master Data' },
    { id: 'data_kelas', icon: Users, label: 'Data Kelas' },
    { id: 'data_mapel', icon: BookOpen, label: 'Mata Pelajaran' },
    { id: 'data_guru', icon: GraduationCap, label: 'Data Guru' },
    { id: 'data_siswa', icon: Users, label: 'Data Siswa' },
    { id: 'data_cp', icon: Target, label: 'Data CP' },
    { type: 'label', label: 'Manajemen Ujian' },
    { id: 'ujian', icon: FileText, label: 'Bank Ujian' },
    { id: 'kartu_ujian', icon: CreditCard, label: 'Kartu Ujian' },
    { id: 'monitor', icon: Radio, label: 'Live Monitor' },
    { id: 'rekap', icon: PieChart, label: 'Rekap Nilai' },
    { id: 'progres_guru', icon: ClipboardCheck, label: 'Progres Tugas Guru' },
    { type: 'label', label: 'Sistem' },
    { id: 'log_aktivitas', icon: Activity, label: 'Log Aktivitas' },
    { id: 'settings', icon: Settings, label: 'Pengaturan' },
  ];

  const menusPengawas = [
    { id: 'home', icon: LayoutDashboard, label: 'Dashboard Pengawas' },
    { type: 'label', label: 'Aktivitas Ujian' },
    { id: 'input_cp', icon: Target, label: 'Input CP' },
    { id: 'preview_soal', icon: Eye, label: 'Preview Soal' },
    { id: 'monitor', icon: Radio, label: 'Live Monitor' },
    { id: 'koreksi', icon: PenTool, label: 'Koreksi Essay' },
    { id: 'katrol_asli', icon: Scale, label: 'Penyesuaian Nilai' },
    { id: 'katrol', icon: Scale, label: 'Nilai Akhir' },
  ];

  const menusSiswa = [
    { id: 'home', icon: LayoutDashboard, label: 'Beranda Ujian' },
  ];

  const activeMenus = (user?.role === 'Admin' ? menusAdmin : user?.role === 'Pengawas' ? menusPengawas : menusSiswa).filter(m => {
    if (m.id === 'katrol_asli' && settings?.fitur_katrol === false) return false;
    return true;
  });

  const renderContent = () => {
    switch (activeMenu) {
      case 'home':
        return user?.role === 'Admin' ? <AdminHome onNavigate={setActiveMenu} /> : user?.role === 'Siswa' ? <StudentHome onStartExam={setActiveExam} /> : <PengawasHome onNavigate={setActiveMenu} />;
      default:
        if (activeMenu === 'settings') return <div className="w-full flex justify-center"><SettingsView /></div>;
        if (activeMenu === 'katrol_asli') return <div className="w-full flex justify-center"><KatrolNilaiAsli /></div>;
        if (activeMenu === 'preview_soal') return <div className="w-full flex justify-center"><PreviewSoalView /></div>;
        if (activeMenu === 'kartu_ujian') return <div className="w-full flex justify-center print:p-0 print:block"><KartuUjianView /></div>;
        if (activeMenu === 'progres_guru') return <div className="w-full flex justify-center"><AdminTeacherProgressView /></div>;
        return <div className="w-full flex justify-center"><GenericView menu={activeMenu} /></div>;
    }
  };

  const mobileBottomItems =
    user?.role === 'Admin'
      ? [
          { id: 'home', icon: LayoutDashboard, label: 'Beranda' },
          { id: 'ujian', icon: FileText, label: 'Ujian' },
          { id: 'monitor', icon: Radio, label: 'Monitor' },
          { id: 'rekap', icon: PieChart, label: 'Rekap' },
        ]
      : user?.role === 'Pengawas'
      ? [
          { id: 'home', icon: LayoutDashboard, label: 'Beranda' },
          { id: 'preview_soal', icon: Eye, label: 'Soal' },
          { id: 'monitor', icon: Radio, label: 'Monitor' },
          { id: 'katrol', icon: Scale, label: 'Nilai' },
        ]
      : [];

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6 }}
      className="flex h-screen h-[100dvh] overflow-hidden bg-slate-50 print:block print:h-auto print:overflow-visible print:bg-white"
    >
      
      {/* Mobile Sidebar Overlay */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div 
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-slate-900/60 z-40 md:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside 
        className={cn(
          "w-[280px] max-w-[85vw] glass-panel border-r border-slate-200 shadow-xl md:shadow-none fixed md:relative z-50 h-full flex flex-col transition-transform duration-300 print:hidden",
          isSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        )}
      >
        <div className="p-5 sm:p-6 flex items-center justify-between md:justify-start gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-violet-600 text-white flex items-center justify-center shadow-[0_0_15px_rgba(139,92,246,0.4)] shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <span className="font-bold text-xl sm:text-2xl text-slate-900 tracking-tight truncate">CBT SMART APP</span>
          </div>
          <button
            onClick={toggleSidebar}
            aria-label="Tutup Menu"
            className="md:hidden text-slate-500 hover:text-slate-900 bg-white border border-slate-200 w-10 h-10 rounded-full flex items-center justify-center shrink-0 btn-touch"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-3 mx-4 my-1 rounded-[1.5rem] bg-white border border-slate-200 flex items-center gap-3 shrink-0">
          <img 
            src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(user?.nama || 'User')}&backgroundColor=4f46e5`} 
            alt="Avatar" 
            className="w-10 h-10 rounded-full border-2 border-violet-500 object-cover shrink-0 bg-slate-100"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-800 truncate">{user?.nama}</p>
            <p className="text-[10px] font-bold text-violet-500 uppercase tracking-widest truncate">{user?.role}</p>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-4 py-3 space-y-1 custom-scrollbar" aria-label="Menu Utama">
          {activeMenus.map((item, idx) => {
            if ('type' in item && item.type === 'label') {
              return (
                <div key={`label-${idx}`} className="px-3 py-2 text-[10px] text-slate-500 font-bold uppercase tracking-widest mt-3 mb-1">
                  {item.label}
                </div>
              );
            }
            if ('id' in item && item.id) {
              const Icon = item.icon!;
              const isActive = activeMenu === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => { setActiveMenu(item.id); setIsSidebarOpen(false); }}
                  className={cn(
                    "w-full flex items-center px-4 py-3 min-h-[44px] rounded-xl font-medium transition-all duration-200 outline-none text-sm text-left cursor-pointer",
                    isActive 
                      ? "bg-violet-600 text-white shadow-[0_4px_12px_rgba(139,92,246,0.3)]"
                      : "text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 bg-transparent"
                  )}
                >
                  <Icon className={cn("w-5 h-5 mr-3 shrink-0", isActive ? "text-violet-200" : "text-slate-500")} />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            }
            return null;
          })}
        </nav>

        <div className="p-4 shrink-0 border-t border-slate-100">
          <button 
            onClick={logout} 
            className="w-full flex items-center justify-center gap-2 bg-rose-50 text-rose-600 hover:bg-rose-100 py-3 min-h-[44px] rounded-full text-sm font-semibold transition-colors btn-touch"
          >
            <LogOut className="w-4 h-4" /> Keluar
          </button>
        </div>
      </motion.aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-full min-w-0 relative overflow-hidden bg-slate-50 print:block print:h-auto print:overflow-visible print:bg-white">
        <header className="px-3 sm:px-6 py-2 sm:py-3 flex justify-between items-center gap-2 z-30 sticky top-0 shrink-0 h-14 md:h-16 bg-slate-50/90 backdrop-blur-md border-b border-slate-200/60 md:border-b-0 print:hidden">
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
            <button
              onClick={toggleSidebar}
              aria-label="Buka Menu"
              className="md:hidden text-slate-600 hover:text-slate-900 bg-white border border-slate-200 w-11 h-11 rounded-full flex items-center justify-center shrink-0 btn-touch"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h2 className="text-base sm:text-xl md:text-2xl font-bold text-slate-900 tracking-tight capitalize truncate">
              {activeMenus.find(m => 'id' in m && m.id === activeMenu)?.label || activeMenu.replace('_', ' ')}
            </h2>
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <div className="text-xs sm:text-sm font-medium text-slate-600 bg-white px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-full border border-slate-200 flex items-center gap-2 tabular-nums">
              <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse shrink-0" />
              {currentTime.toLocaleTimeString('id-ID')}
            </div>
            {user?.role === 'Siswa' && (
              <button
                onClick={logout}
                aria-label="Keluar"
                className="md:hidden text-rose-600 bg-rose-50 border border-rose-200 w-10 h-10 rounded-full flex items-center justify-center shrink-0 btn-touch"
                title="Keluar"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        <div className={cn(
          "flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8 custom-scrollbar relative print:overflow-visible print:p-0",
          mobileBottomItems.length > 0 && "pb-20 md:pb-8"
        )}>
           <AnimatePresence mode="wait">
             <motion.div
               key={activeMenu}
               initial={{ opacity: 0, y: 15 }}
               animate={{ opacity: 1, y: 0 }}
               exit={{ opacity: 0, y: -15 }}
               transition={{ duration: 0.2 }}
             >
               {renderContent()}
             </motion.div>
           </AnimatePresence>
        </div>

        {/* Compact Mobile Bottom Navigation Bar */}
        {mobileBottomItems.length > 0 && (
          <nav
            aria-label="Navigasi Cepat Mobile"
            className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 px-1 print:hidden"
          >
            {mobileBottomItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeMenu === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { setActiveMenu(item.id); setIsSidebarOpen(false); }}
                  className={cn(
                    "flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors cursor-pointer",
                    isActive ? "text-violet-600" : "text-slate-500 hover:text-slate-800"
                  )}
                >
                  <Icon className={cn("w-5 h-5", isActive && "text-violet-600")} />
                  <span className="truncate max-w-full px-1">{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-600 hover:text-violet-600 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
              <span>Semua Menu</span>
            </button>
          </nav>
        )}
      </main>

    </motion.div>
  );
}
