import { AnimatePresence, motion } from 'framer-motion';
import type React from 'react';

interface ConnectionStatusProps {
  isConnected: boolean;
}

export const ConnectionStatus: React.FC<ConnectionStatusProps> = ({ isConnected }) => (
  <AnimatePresence>
    {!isConnected && (
      <motion.div
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: 'auto', opacity: 1 }}
        exit={{ height: 0, opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="overflow-hidden"
      >
        <div className="bg-amber-500/10 border-b border-amber-500/20 px-4 py-2 text-center">
          <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
            Conexion perdida. Reconectando...
          </p>
        </div>
      </motion.div>
    )}
  </AnimatePresence>
);
