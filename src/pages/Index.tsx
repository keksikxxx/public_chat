import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

const Index = () => {
  const { user } = useAuth();
  return <Navigate to={user ? "/chat" : "/login"} replace />;
};

export default Index;
