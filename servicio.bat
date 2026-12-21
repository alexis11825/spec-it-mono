@echo on
REM Cargango microservicios...
"concurrently \"cmd /k \\\"set PORT=3001 && nx serve product-service\\\"\" \"cmd /k \\\"set PORT=3002 && nx serve order-service\\\"\" \"cmd /k \\\"set PORT=3003 && nx serve payment-service\\\"\" \"cmd /k \\\"set PORT=3004 && nx serve inventory-service\\\"\"\"cmd /k \\\"set PORT=3005 && nx serve notification-service\\\"\""
 