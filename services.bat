@echo on
REM Cargango microservicios...
CALL SET PORT=3001 && yarn nx serve product-service       
CALL SET PORT=3002 && yarn nx serve order-service         
CALL SET PORT=3003 && yarn nx serve payment-service       
CALL SET PORT=3004 && yarn nx serve inventory-service     
CALL SET PORT=3005 && yarn nx serve notification-service  
