import Sidebar from "./components/layout/Sidebar";
import Header from "./components/layout/Header";
import Dashboard from "./pages/Dashboard";

function App() {
  return (
    <div className="min-h-screen bg-slate-950 text-white lg:flex">
      <div className="hidden lg:block">
        <Sidebar />
      </div>

      <div className="flex-1 min-w-0">
        <Header />
        <main>
          <Dashboard />
        </main>
      </div>
    </div>
  );
}

export default App;
