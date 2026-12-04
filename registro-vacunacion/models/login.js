const conexion = require("../conexion_vacunas");

// Autenticacion contra db_vacunas.usuarios.
// passwordHash debe calcularse con el mismo algoritmo usado al guardar
// usuarios.password_hash. Solo se aceptan cuentas aprobadas.
module.exports = {
    validar(correo, passwordHash) {
        return new Promise((resolve, reject) => {
            conexion.query(
                `select u.id, u.correo, u.nombre, u.rol, u.estado, u.id_centro,
                        c.codigo as centro_codigo
                 from usuarios u
                 left join centros c on c.id = u.id_centro
                 where u.correo = ? and u.password_hash = ? and u.estado = 'aprobado'`,
                [correo, passwordHash],
                (err, resultados) => {
                    if (err) reject(err);
                    else resolve(resultados[0]);
                }
            );
        });
    }
};
